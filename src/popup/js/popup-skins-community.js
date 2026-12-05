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

        function resetBannerObserver() {
            if (bannerObserver) {
                bannerObserver.disconnect();
                bannerObserver = null;
            }
            if (typeof IntersectionObserver !== 'function' || !el.skinCommunityList) return;
            bannerObserver = new IntersectionObserver((entries, obs) => {
                entries.forEach(entry => {
                    if (!entry.isIntersecting) return;
                    const banner = entry.target.dataset.banner;
                    if (banner) {
                        entry.target.style.backgroundImage = `url("${banner}")`;
                        delete entry.target.dataset.banner;
                    }
                    obs.unobserve(entry.target);
                });
            }, {
                root: el.skinCommunityList,
                rootMargin: '120px 0px',
                threshold: 0.01
            });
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

        async function installFromCssUrl(url, metaOverrides = {}) {
            if (isInstalling) return false;
            if (!isAllowedUrl(url, allowedHosts)) {
                setStatus('Only GitHub / Gist HTTPS URLs are allowed.');
                return false;
            }
            const installId = ++activeInstallId;
            isInstalling = true;
            setStatus('Downloading skin...');
            try {
                const res = await fetch(url.trim());
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const rawCss = await res.text();
                if (installId !== activeInstallId) return false;
                const opt = await maybeOptimizeCss(rawCss);
                if (installId !== activeInstallId) return false;
                const processedCss = opt.css;
                const { css, warnings } = sanitize ? sanitize(processedCss) : { css: processedCss, warnings: [] };
                if (!css.trim()) {
                    setStatus('Skin CSS was empty after sanitization.');
                    return false;
                }
                const parsed = parseMeta ? parseMeta(processedCss) : { name: '', author: '', preview: '' };
                const id = metaOverrides.id || `comm-${Date.now()}`;
                const banner = (metaOverrides.banner && isAllowedUrl(metaOverrides.banner, allowedHosts))
                    ? metaOverrides.banner
                    : parsed.preview;
                ctx.upsertSavedSkin({
                    id,
                    name: metaOverrides.name || parsed.name || 'Community Skin',
                    author: metaOverrides.author || parsed.author || '',
                    css,
                    preview: banner || '',
                    sourceUrl: url.trim()
                });
                const savedKb = Math.round((opt.savedBytes || 0) / 1024);
                const okMsg = savedKb > 0
                    ? `Installed to Skin Gallery! (trimmed ${savedKb} KB)`
                    : 'Installed to Skin Gallery!';
                setStatus(warnings.length ? warnings[0] : okMsg);
                return true;
            } catch (err) {
                if (installId === activeInstallId) {
                    setStatus(`Fetch failed: ${err.message}`);
                }
                return false;
            } finally {
                if (installId === activeInstallId) {
                    isInstalling = false;
                }
            }
        }

        function renderEmptyMessage(text) {
            const empty = document.createElement('div');
            empty.className = 'skin-banner-sub';
            empty.style.padding = '8px 4px';
            empty.textContent = text;
            el.skinCommunityList.appendChild(empty);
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
            sortEntriesAlphabetically(filtered).forEach(entry => {
                if (!entry?.cssUrl || !isAllowedUrl(entry.cssUrl, allowedHosts)) return;
                const installed = ctx.getSavedSkins().some(s => s.id === entry.id || s.sourceUrl === entry.cssUrl);
                const tile = buildCommunityTile(entry, installed, allowedHosts, async (item, btn) => {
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
                });
                el.skinCommunityList.appendChild(tile);
                if (bannerObserver && tile.dataset.banner) {
                    bannerObserver.observe(tile);
                }
            });
        }

        async function loadIndex(forceRefresh = false) {
            setStatus('Checking community skins...');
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

        function bindEvents() {
            if (el.skinCommunityRefresh) {
                el.skinCommunityRefresh.addEventListener('click', () => loadIndex(true));
            }
            if (el.skinUrlFetchBtn && el.skinUrlInput) {
                el.skinUrlFetchBtn.addEventListener('click', async () => {
                    if (isInstalling) return;
                    el.skinUrlFetchBtn.disabled = true;
                    let ok = false;
                    try {
                        ok = await installFromCssUrl(el.skinUrlInput.value);
                    } finally {
                        el.skinUrlFetchBtn.disabled = false;
                    }
                    if (ok) {
                        el.skinUrlInput.value = '';
                        if (el.skinSanitizerWarn) {
                            el.skinSanitizerWarn.textContent = '';
                            el.skinSanitizerWarn.classList.remove('visible');
                        }
                    } else if (el.skinSanitizerWarn && el.skinCommunityStatus?.textContent) {
                        el.skinSanitizerWarn.textContent = el.skinCommunityStatus.textContent;
                        el.skinSanitizerWarn.classList.add('visible');
                    }
                });
            }
        }

        return { loadIndex, bindEvents, setSearchQuery };
    };
})();
