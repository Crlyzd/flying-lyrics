// =========================================================
//  popup-skins-community.js
//  Fetches community skins index from GitHub Pages (with 1h
//  local cache) and supports allowlisted raw GitHub/Gist URL installs.
// =========================================================

window.FLYING_LYRICS = window.FLYING_LYRICS || {};
window.FLYING_LYRICS.popup = window.FLYING_LYRICS.popup || {};

(() => {
    const CACHE_TTL_MS = 60 * 60 * 1000;

    function isAllowedUrl(rawUrl, allowedHosts) {
        try {
            const parsed = new URL(rawUrl.trim());
            if (parsed.protocol !== 'https:') return false;
            return allowedHosts.includes(parsed.hostname.toLowerCase());
        } catch {
            return false;
        }
    }

    function sortEntriesAlphabetically(entries) {
        return [...entries].sort((a, b) =>
            (a?.name || 'Community Skin').localeCompare(
                b?.name || 'Community Skin',
                undefined,
                { sensitivity: 'base', numeric: true }
            )
        );
    }

    function filterEntriesByQuery(entries, query) {
        const needle = (query || '').trim().toLowerCase();
        if (!needle) return entries;
        return entries.filter(entry =>
            (entry?.name || '').toLowerCase().includes(needle) ||
            (entry?.author || '').toLowerCase().includes(needle)
        );
    }

    function buildCommunityTile(entry, isInstalled, allowedHosts, onInstall) {
        const tile = document.createElement('div');
        tile.className = 'skin-banner-tile';
        if (entry.banner && isAllowedUrl(entry.banner, allowedHosts)) {
            if (typeof IntersectionObserver === 'function') {
                tile.dataset.banner = entry.banner;
            } else {
                tile.style.backgroundImage = `url("${entry.banner}")`;
            }
        }

        const scrim = document.createElement('div');
        scrim.className = 'skin-banner-scrim';

        const meta = document.createElement('div');
        meta.className = 'skin-banner-meta';
        const title = document.createElement('div');
        title.className = 'skin-banner-title';
        title.textContent = entry.name || 'Community Skin';
        const sub = document.createElement('div');
        sub.className = 'skin-banner-sub';
        sub.textContent = entry.author ? `by ${entry.author}` : 'Community';
        meta.append(title, sub);

        const actions = document.createElement('div');
        actions.className = 'skin-banner-actions';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `skin-comm-get-btn${isInstalled ? ' installed' : ''}`;
        btn.textContent = isInstalled ? 'Installed' : 'Get';
        btn.disabled = isInstalled;
        btn.addEventListener('click', () => onInstall(entry, btn));
        actions.appendChild(btn);

        tile.append(scrim, meta, actions);
        return tile;
    }

    window.FLYING_LYRICS.popup.createCommunityGalleryController = function (ctx) {
        const popup = window.FLYING_LYRICS.popup;
        const el = popup.el;
        const sanitize = window.FLYING_LYRICS.sanitizeSkinCss;
        const parseMeta = window.FLYING_LYRICS.parseSkinCssMetadata;
        const allowedHosts = popup.ALLOWED_SKIN_URL_HOSTS || ['crlyzd.github.io', 'raw.githubusercontent.com', 'gist.githubusercontent.com'];
        let bannerObserver = null;
        let currentEntries = [];
        let searchQuery = '';
        let isInstalling = false;
        let activeInstallId = 0;
        let hasCommunityPerms = true;

        async function checkCommunityPerms() {
            const perms = window.FLYING_LYRICS?.permissions;
            if (!perms) return true;
            hasCommunityPerms = await perms.hasOrigins(perms.COMMUNITY_ORIGINS);
            el.commPermBanner?.classList.toggle('visible', !hasCommunityPerms);
            if (hasCommunityPerms && el.btnGrantCommPerms) {
                el.btnGrantCommPerms.disabled = false;
            }
            return hasCommunityPerms;
        }

        function resetBannerObserver() {
            if (bannerObserver) {
                bannerObserver.disconnect();
                bannerObserver = null;
            }
            const createObserver = popup.skinGallery?.createBannerObserver;
            bannerObserver = typeof createObserver === 'function'
                ? createObserver(el.skinCommunityList)
                : null;
        }

        function setStatus(msg) {
            if (el.skinCommunityStatus) el.skinCommunityStatus.textContent = msg;
        }

        async function maybeOptimizeCss(rawCss) {
            if (!ctx.isLowQualityAssetsEnabled?.() || typeof popup.optimizeSkinCssAssets !== 'function') {
                return { css: rawCss, savedBytes: 0 };
            }
            setStatus('Optimizing skin images...');
            return popup.optimizeSkinCssAssets(rawCss);
        }

        async function fetchAndPrepareSkinCss(trimmedUrl, installId) {
            const res = await fetch(trimmedUrl);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const rawCss = await res.text();
            if (installId !== activeInstallId) return null;
            const opt = await maybeOptimizeCss(rawCss);
            if (installId !== activeInstallId) return null;
            const processedCss = opt.css;
            const { css, warnings } = sanitize ? sanitize(processedCss) : { css: processedCss, warnings: [] };
            return { processedCss, css, warnings, savedBytes: opt.savedBytes || 0 };
        }

        function buildInstalledSkinPayload(prepared, trimmedUrl, metaOverrides) {
            const parsed = parseMeta ? parseMeta(prepared.processedCss) : { name: '', author: '', preview: '' };
            const banner = (metaOverrides.banner && isAllowedUrl(metaOverrides.banner, allowedHosts))
                ? metaOverrides.banner
                : parsed.preview;
            return {
                id: metaOverrides.id || `comm-${Date.now()}`,
                name: metaOverrides.name || parsed.name || 'Community Skin',
                author: metaOverrides.author || parsed.author || '',
                css: prepared.css,
                preview: banner || '',
                sourceUrl: trimmedUrl
            };
        }

        function getSaveFailedStatus() {
            const maxSkins = popup.MAX_SAVED_SKINS || 30;
            if (el.skinLimitBanner?.classList.contains('visible') && el.skinLimitBannerText?.textContent) {
                return el.skinLimitBannerText.textContent;
            }
            if (ctx.getSavedSkins().length >= maxSkins) {
                return `Gallery full (${maxSkins}/${maxSkins}). Remove a skin in Installed first.`;
            }
            return 'Could not save skin — storage limit reached or save in progress.';
        }

        async function installFromCssUrl(url, metaOverrides = {}) {
            if (isInstalling) return false;
            const trimmedUrl = (url || '').trim();
            if (!isAllowedUrl(trimmedUrl, allowedHosts)) {
                setStatus('Only GitHub / Gist HTTPS URLs are allowed.');
                return false;
            }
            if (!hasCommunityPerms) {
                el.commPermBanner?.classList.add('visible');
                setStatus('Permission needed for GitHub URLs — click Allow in Community Skins.');
                return false;
            }
            const installId = ++activeInstallId;
            isInstalling = true;
            setStatus('Downloading skin...');
            try {
                const prepared = await fetchAndPrepareSkinCss(trimmedUrl, installId);
                if (!prepared) return false;
                if (!prepared.css.trim()) {
                    setStatus('Skin CSS was empty after sanitization.');
                    return false;
                }
                const saved = await ctx.upsertSavedSkin(
                    buildInstalledSkinPayload(prepared, trimmedUrl, metaOverrides)
                );
                if (!saved) {
                    setStatus(getSaveFailedStatus());
                    return false;
                }
                const savedKb = Math.round(prepared.savedBytes / 1024);
                const okMsg = savedKb > 0
                    ? `Installed to Skin Gallery! (trimmed ${savedKb} KB)`
                    : 'Installed to Skin Gallery!';
                setStatus(prepared.warnings.length ? prepared.warnings[0] : okMsg);
                return true;
            } catch (err) {
                if (installId === activeInstallId) setStatus(`Fetch failed: ${err.message}`);
                return false;
            } finally {
                if (installId === activeInstallId) isInstalling = false;
            }
        }

        function renderEmptyMessage(text) {
            const empty = document.createElement('div');
            empty.className = 'skin-banner-sub';
            empty.style.padding = '8px 4px';
            empty.textContent = text;
            el.skinCommunityList.appendChild(empty);
        }

        async function handleTileInstallClick(item, btn) {
            if (isInstalling) return;
            btn.disabled = true;
            btn.textContent = '...';
            let ok = false;
            try {
                ok = await installFromCssUrl(item.cssUrl, item);
            } finally {
                if (ok) {
                    btn.textContent = 'Installed';
                    btn.classList.add('installed');
                } else {
                    btn.disabled = false;
                    btn.textContent = 'Get';
                }
            }
        }

        function appendCommunityTile(entry) {
            if (!entry?.cssUrl || !isAllowedUrl(entry.cssUrl, allowedHosts)) return;
            const installed = ctx.getSavedSkins().some(s => s.id === entry.id || s.sourceUrl === entry.cssUrl);
            const tile = buildCommunityTile(entry, installed, allowedHosts, handleTileInstallClick);
            el.skinCommunityList.appendChild(tile);
            if (!tile.dataset.banner) return;
            if (bannerObserver) {
                bannerObserver.observe(tile);
            } else {
                tile.style.backgroundImage = `url("${tile.dataset.banner}")`;
                delete tile.dataset.banner;
            }
        }

        function renderList(entries) {
            if (!el.skinCommunityList) return;
            el.skinCommunityList.replaceChildren();
            resetBannerObserver();
            if (!Array.isArray(entries) || entries.length === 0) {
                renderEmptyMessage('No community skins published yet. Paste a raw GitHub / Gist .css URL above!');
                return;
            }
            const filtered = filterEntriesByQuery(entries, searchQuery);
            if (filtered.length === 0) {
                renderEmptyMessage(`No community skins matching "${searchQuery.trim()}"`);
                return;
            }
            sortEntriesAlphabetically(filtered).forEach(appendCommunityTile);
        }

        async function loadIndex(forceRefresh = false) {
            setStatus('Checking community skins...');
            const allowed = await checkCommunityPerms();
            if (!allowed) {
                currentEntries = [];
                if (el.skinCommunityList) el.skinCommunityList.replaceChildren();
                setStatus('Permission needed to load community skins.');
                return;
            }
            chrome.storage.local.get({ communitySkinsCache: null }, async ({ communitySkinsCache }) => {
                const now = Date.now();
                if (!forceRefresh && communitySkinsCache && (now - communitySkinsCache.ts < CACHE_TTL_MS)) {
                    currentEntries = communitySkinsCache.items || [];
                    renderList(currentEntries);
                    setStatus('Hosted free on GitHub Pages');
                    return;
                }
                try {
                    const res = await fetch(popup.COMMUNITY_SKINS_URL);
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    const data = await res.json();
                    const items = Array.isArray(data) ? data : (Array.isArray(data?.skins) ? data.skins : []);
                    currentEntries = items;
                    chrome.storage.local.set({ communitySkinsCache: { ts: now, items } });
                    renderList(currentEntries);
                    setStatus('Hosted free on GitHub Pages');
                } catch {
                    currentEntries = communitySkinsCache?.items || [];
                    renderList(currentEntries);
                    setStatus('Offline or index not published yet');
                }
            });
        }

        function setSearchQuery(query) {
            searchQuery = query || '';
            renderList(currentEntries);
        }

        function updateUrlFetchFeedback(ok) {
            if (ok) {
                el.skinUrlInput.value = '';
                if (el.skinSanitizerWarn) {
                    el.skinSanitizerWarn.textContent = '';
                    el.skinSanitizerWarn.classList.remove('visible');
                }
                return;
            }
            if (el.skinSanitizerWarn && el.skinCommunityStatus?.textContent) {
                el.skinSanitizerWarn.textContent = el.skinCommunityStatus.textContent;
                el.skinSanitizerWarn.classList.add('visible');
            }
        }

        function updateCommBannerMessage(msg) {
            const label = el.commPermBanner?.querySelector('span');
            if (label) label.textContent = msg;
        }

        async function resolveUrlPermission(permPromise) {
            if (!permPromise) return true;
            const permRes = await permPromise;
            const granted = Boolean(permRes?.granted);
            hasCommunityPerms = granted;
            el.commPermBanner?.classList.toggle('visible', !granted);
            if (!granted) {
                const unsupported = Boolean(permRes?.unsupported);
                if (el.btnGrantCommPerms) el.btnGrantCommPerms.disabled = unsupported;
                const msg = unsupported
                    ? 'Enable GitHub site access in extension settings.'
                    : 'Permission needed for GitHub URLs — allow access to fetch skins.';
                if (unsupported) updateCommBannerMessage(msg);
                setStatus(msg);
            }
            return granted;
        }

        async function handleUrlFetchClick() {
            if (isInstalling) return;
            const rawUrl = el.skinUrlInput.value;
            const perms = window.FLYING_LYRICS?.permissions;
            const hadCommunityPerms = hasCommunityPerms;
            // Invoke requestOriginsSync synchronously before any await for Firefox gesture token
            const permPromise = (!hadCommunityPerms && perms && isAllowedUrl(rawUrl, allowedHosts))
                ? perms.requestOriginsSync(perms.COMMUNITY_ORIGINS)
                : null;

            el.skinUrlFetchBtn.disabled = true;
            let ok = false;
            try {
                const canFetch = await resolveUrlPermission(permPromise);
                if (canFetch && !hadCommunityPerms && permPromise) loadIndex(true);
                if (canFetch) ok = await installFromCssUrl(rawUrl);
            } finally {
                el.skinUrlFetchBtn.disabled = false;
            }
            updateUrlFetchFeedback(ok);
        }

        function handleGrantCommPermsClick() {
            const perms = window.FLYING_LYRICS?.permissions;
            if (!perms || !el.btnGrantCommPerms) return;
            const reqPromise = perms.requestOriginsSync(perms.COMMUNITY_ORIGINS);
            el.btnGrantCommPerms.disabled = true;
            reqPromise.then((res) => {
                if (res?.granted) {
                    el.btnGrantCommPerms.disabled = false;
                    hasCommunityPerms = true;
                    el.commPermBanner?.classList.remove('visible');
                    loadIndex(true);
                    return;
                }
                el.btnGrantCommPerms.disabled = Boolean(res?.unsupported);
                const msg = res?.unsupported
                    ? 'Enable GitHub site access in extension settings.'
                    : 'Permission denied — click Allow to retry.';
                if (res?.unsupported) updateCommBannerMessage(msg);
                setStatus(msg);
            });
        }

        function bindEvents() {
            checkCommunityPerms();
            if (el.skinCommunityRefresh) {
                el.skinCommunityRefresh.addEventListener('click', () => loadIndex(true));
            }
            if (el.skinUrlFetchBtn && el.skinUrlInput) {
                el.skinUrlFetchBtn.addEventListener('click', handleUrlFetchClick);
            }
            if (el.btnGrantCommPerms) {
                el.btnGrantCommPerms.addEventListener('click', handleGrantCommPermsClick);
            }
        }

        return { loadIndex, bindEvents, setSearchQuery, refreshList: () => renderList(currentEntries) };
    };
})();
