// =========================================================
//  popup-skins-assets.js
//  Client-side CSS inline raster image downscaler & WebP encoder,
//  plus banner preview file compression for Skin Studio.
// =========================================================

window.FLYING_LYRICS = window.FLYING_LYRICS || {};
window.FLYING_LYRICS.popup = window.FLYING_LYRICS.popup || {};

(() => {
    const MAX_RAW_CSS_FOR_OPT = 2 * 1024 * 1024;
    const DEFAULT_MAX_EDGE = 480;
    const DEFAULT_QUALITY = 0.70;
    const DEFAULT_MIN_CHARS = 16384;
    const MAX_HEADER_BASE64_CHARS = 16384;

    const URL_RASTER_RE = /url\(\s*(['"]?)(data:image\/(?:webp|png|jpeg);base64,[a-z0-9+/=]+)\1\s*\)/gi;
    const PREVIEW_RASTER_RE = /\/\*\s*@preview:\s*(data:image\/(?:webp|png|jpeg);base64,[a-z0-9+/=]+)\s*\*\//gi;

    function readFile(file, method) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
            reader.onload = () => resolve(String(reader.result || ''));
            reader[method](file);
        });
    }

    function loadImage(src) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Failed to decode image'));
            img.src = src;
        });
    }

    function encodeCanvas(img, width, height, mime, quality) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return '';
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);
        return canvas.toDataURL(mime, quality);
    }

    function computeTargetSize(width, height, maxEdge) {
        if (!width || !height) return { width: 0, height: 0 };
        const longest = Math.max(width, height);
        if (longest <= maxEdge) return { width, height };
        const scale = maxEdge / longest;
        return {
            width: Math.max(1, Math.round(width * scale)),
            height: Math.max(1, Math.round(height * scale))
        };
    }

    function isAnimatedWebp(bytes) {
        if (bytes.length < 21) return false;
        if (bytes.slice(0, 4) !== 'RIFF' || bytes.slice(8, 12) !== 'WEBP') return false;
        const fourCC = bytes.slice(12, 16);
        if (fourCC === 'ANIM') return true;
        if (fourCC !== 'VP8X') return false;
        return (bytes.charCodeAt(20) & 0x02) !== 0 || bytes.slice(30, 34) === 'ANIM';
    }

    function readUint32BE(bytes, offset) {
        return (
            (bytes.charCodeAt(offset) << 24) |
            (bytes.charCodeAt(offset + 1) << 16) |
            (bytes.charCodeAt(offset + 2) << 8) |
            bytes.charCodeAt(offset + 3)
        ) >>> 0;
    }

    function isAnimatedPng(bytes) {
        if (bytes.length < 16 || bytes.slice(0, 8) !== '\x89PNG\r\n\x1a\n') return false;
        let offset = 8;
        while (offset + 8 <= bytes.length) {
            const chunkLen = readUint32BE(bytes, offset);
            const chunkType = bytes.slice(offset + 4, offset + 8);
            if (chunkType === 'acTL') return true;
            if (chunkType === 'IDAT' || chunkType === 'IEND') return false;
            offset += 12 + chunkLen;
        }
        return false;
    }

    function isAnimatedAsset(dataUri) {
        const commaIdx = dataUri.indexOf(',');
        if (commaIdx === -1) return false;
        const payload = dataUri.slice(commaIdx + 1);
        const sliceLen = Math.min(payload.length, MAX_HEADER_BASE64_CHARS);
        const alignedLen = sliceLen - (sliceLen % 4);
        if (alignedLen < 4) return false;
        try {
            const bytes = atob(payload.slice(0, alignedLen));
            return isAnimatedWebp(bytes) || isAnimatedPng(bytes);
        } catch {
            return false;
        }
    }

    async function downscaleDataUri(dataUri, opts) {
        if (isAnimatedAsset(dataUri)) return dataUri;
        try {
            const img = await loadImage(dataUri);
            const srcW = img.naturalWidth || img.width;
            const srcH = img.naturalHeight || img.height;
            const target = computeTargetSize(srcW, srcH, opts.maxEdge);
            if (!target.width || !target.height) return dataUri;
            const encoded = encodeCanvas(img, target.width, target.height, 'image/webp', opts.quality);
            if (!encoded.startsWith('data:image/webp')) return dataUri;
            return encoded.length < dataUri.length ? encoded : dataUri;
        } catch {
            return dataUri;
        }
    }

    function collectMatchesIntoMap(rawCss, regex, groupIndex, minChars, targetMap) {
        regex.lastIndex = 0;
        let match;
        while ((match = regex.exec(rawCss)) !== null) {
            const uri = match[groupIndex];
            if (uri && uri.length >= minChars && !targetMap.has(uri)) {
                targetMap.set(uri, uri);
            }
        }
    }

    function collectRasterUris(rawCss, minChars) {
        const seen = new Map();
        collectMatchesIntoMap(rawCss, URL_RASTER_RE, 2, minChars, seen);
        collectMatchesIntoMap(rawCss, PREVIEW_RASTER_RE, 1, minChars, seen);
        return seen;
    }

    function replaceRasterUris(rawCss, replacements) {
        let out = rawCss.replace(URL_RASTER_RE, (full, quote, uri) => {
            const next = replacements.get(uri);
            return (next && next !== uri) ? `url(${quote}${next}${quote})` : full;
        });
        out = out.replace(PREVIEW_RASTER_RE, (full, uri) => {
            const next = replacements.get(uri);
            return (next && next !== uri) ? `/* @preview: ${next} */` : full;
        });
        return out;
    }

    /**
     * Downscales oversized inline raster data URIs inside skin CSS to WebP.
     * Skips SVGs, small assets, animated WebP/APNG files, and any re-encoding
     * that does not strictly reduce byte length.
     *
     * @param {string} rawCss
     * @param {{ maxEdge?: number, quality?: number, minChars?: number }} [opts]
     * @returns {Promise<{ css: string, trimmedCount: number, savedBytes: number }>}
     */
    async function optimizeSkinCssAssets(rawCss, opts = {}) {
        if (typeof rawCss !== 'string' || !rawCss.trim() || rawCss.length > MAX_RAW_CSS_FOR_OPT) {
            return { css: typeof rawCss === 'string' ? rawCss : '', trimmedCount: 0, savedBytes: 0 };
        }
        const maxEdge = Number.isFinite(opts.maxEdge) ? opts.maxEdge : DEFAULT_MAX_EDGE;
        const quality = Number.isFinite(opts.quality) ? opts.quality : DEFAULT_QUALITY;
        const minChars = Number.isFinite(opts.minChars) ? opts.minChars : DEFAULT_MIN_CHARS;

        const uriMap = collectRasterUris(rawCss, minChars);
        if (uriMap.size === 0) {
            return { css: rawCss, trimmedCount: 0, savedBytes: 0 };
        }

        const uniqueUris = Array.from(uriMap.keys());
        const optimizedList = await Promise.all(
            uniqueUris.map(uri => downscaleDataUri(uri, { maxEdge, quality }))
        );

        let trimmedCount = 0;
        uniqueUris.forEach((orig, idx) => {
            const next = optimizedList[idx];
            if (next && next !== orig && next.length < orig.length) {
                uriMap.set(orig, next);
                trimmedCount++;
            }
        });

        if (trimmedCount === 0) {
            return { css: rawCss, trimmedCount: 0, savedBytes: 0 };
        }

        const css = replaceRasterUris(rawCss, uriMap);
        return { css, trimmedCount, savedBytes: Math.max(0, rawCss.length - css.length) };
    }

    /**
     * Reads a local .css skin file while enforcing the 2 MB raw safety cap.
     *
     * @param {File} file
     * @returns {Promise<string>}
     */
    async function readSkinCssFile(file) {
        if (!file) throw new Error('No skin CSS file selected.');
        if (typeof file.size === 'number' && file.size > MAX_RAW_CSS_FOR_OPT) {
            throw new Error('CSS file exceeds the 2 MB safety limit.');
        }
        const text = await readFile(file, 'readAsText');
        if (text.length > MAX_RAW_CSS_FOR_OPT) {
            throw new Error('CSS file exceeds the 2 MB safety limit.');
        }
        return text;
    }

    /**
     * Compresses a user-selected banner image file into a 360px-wide JPEG data URI.
     *
     * @param {File} file
     * @returns {Promise<string>}
     */
    async function compressBannerFile(file) {
        const dataUrl = await readFile(file, 'readAsDataURL');
        const img = await loadImage(dataUrl);
        const scale = Math.min(1, 360 / img.width);
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        return encodeCanvas(img, width, height, 'image/jpeg', 0.72);
    }

    function triggerCssDownload(text, filename) {
        const blob = new Blob([text], { type: 'text/css' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            URL.revokeObjectURL(url);
            a.remove();
        }, 800);
    }

    window.FLYING_LYRICS.popup.optimizeSkinCssAssets = optimizeSkinCssAssets;
    window.FLYING_LYRICS.popup.compressBannerFile = compressBannerFile;
    window.FLYING_LYRICS.popup.readSkinCssFile = readSkinCssFile;
    window.FLYING_LYRICS.popup.triggerCssDownload = triggerCssDownload;
})();
