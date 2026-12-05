(() => {
    const globalScope = typeof globalThis !== 'undefined' ? globalThis : window;
    const fl = globalScope.FLYING_LYRICS = globalScope.FLYING_LYRICS || {};

    const MAX_SKIN_CSS_LENGTH = 163840;
    const MAX_INLINE_DATA_URI_LENGTH = 98304;
    const GOOGLE_FONT_IMPORT_RE = /^@import\s+(?:url\(\s*(['"]?)(https:\/\/fonts\.googleapis\.com\/css2\?[^)'"\s;]+)\1\s*\)|(['"])(https:\/\/fonts\.googleapis\.com\/css2\?[^'"\s;]+)\3)\s*;?$/i;
    const ALLOWED_DATA_URI_RE = /^data:image\/(?:svg\+xml|png|webp|jpeg);base64,[a-z0-9+/=]+$/i;
    const ALLOWED_SVG_UTF8_RE = /^data:image\/svg\+xml[;,]/i;

    function sanitizeAtRules(css, warnings) {
        let strippedImports = false;
        let out = css.replace(/@charset\s+[^;]+;/gi, () => {
            strippedImports = true;
            return '';
        });
        out = out.replace(/@import\s+[^;]+;?/gi, (match) => {
            if (GOOGLE_FONT_IMPORT_RE.test(match.trim())) {
                return match;
            }
            strippedImports = true;
            return '/* stripped @import */';
        });
        if (strippedImports) {
            warnings.push('Only @import from fonts.googleapis.com/css2 is allowed; other imports were removed.');
        }
        return out;
    }

    function isSafeUrlTarget(rawTarget) {
        const cleaned = rawTarget.trim().replace(/^['"]|['"]$/g, '');
        if (!cleaned) return false;
        if (ALLOWED_DATA_URI_RE.test(cleaned) || ALLOWED_SVG_UTF8_RE.test(cleaned)) {
            return cleaned.length <= MAX_INLINE_DATA_URI_LENGTH;
        }
        return false;
    }

    function sanitizeUrlTokens(css, warnings) {
        let strippedUrls = false;
        const out = css.replace(/url\(([^)]+)\)/gi, (match, inner) => {
            const trimmed = inner.trim().replace(/^['"]|['"]$/g, '');
            if (trimmed.startsWith('https://fonts.googleapis.com/css2?')) {
                return match;
            }
            if (isSafeUrlTarget(inner)) {
                return match;
            }
            strippedUrls = true;
            return 'none /* stripped url() */';
        });
        if (strippedUrls) {
            warnings.push('External url() references and oversized data URIs were removed for privacy & MV3 security.');
        }
        return out;
    }

    function stripLegacyVectors(css, warnings) {
        const legacyRe = /expression\s*\(|-moz-binding\s*:|behavior\s*:|<\/?style/gi;
        if (legacyRe.test(css)) {
            warnings.push('Unsafe legacy CSS expressions or tags were removed.');
            return css.replace(legacyRe, '/* blocked */');
        }
        return css;
    }

    /**
     * Sanitizes user-supplied skin CSS for safe MV3 injection.
     * Strictly allowlists Google Fonts v2 @import rules and small inline image data URIs.
     *
     * @param {string} rawCss
     * @returns {{ css: string, warnings: string[] }}
     */
    fl.sanitizeSkinCss = function (rawCss) {
        const warnings = [];
        if (typeof rawCss !== 'string' || !rawCss.trim()) {
            return { css: '', warnings };
        }
        let css = rawCss;
        if (css.length > MAX_SKIN_CSS_LENGTH) {
            css = css.slice(0, MAX_SKIN_CSS_LENGTH);
            warnings.push('CSS exceeded the 160 KB cap and was truncated.');
        }
        css = stripLegacyVectors(css, warnings);
        css = sanitizeAtRules(css, warnings);
        css = sanitizeUrlTokens(css, warnings);
        return { css, warnings };
    };

    /**
     * Extracts optional `@name`, `@author`, and `@preview` metadata comments from a .css skin header.
     *
     * @param {string} rawCss
     * @returns {{ name: string, author: string, preview: string }}
     */
    fl.parseSkinCssMetadata = function (rawCss) {
        if (typeof rawCss !== 'string') return { name: '', author: '', preview: '' };
        const nameMatch = rawCss.match(/\/\*\s*@name:\s*([^*\n\r]{1,48})\s*\*\//i);
        const authorMatch = rawCss.match(/\/\*\s*@author:\s*([^*\n\r]{1,48})\s*\*\//i);
        const previewMatch = rawCss.match(/\/\*\s*@preview:\s*(data:image\/(?:jpeg|png|webp|svg\+xml);base64,[a-z0-9+/=]+)\s*\*\//i);
        const preview = previewMatch && previewMatch[1].length <= MAX_INLINE_DATA_URI_LENGTH ? previewMatch[1] : '';
        return {
            name: nameMatch ? nameMatch[1].trim() : '',
            author: authorMatch ? authorMatch[1].trim() : '',
            preview
        };
    };
})();
