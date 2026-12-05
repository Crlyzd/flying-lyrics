// =========================================================
//  popup-skins.js
//  Skin Gallery (Installed presets & saved custom slots),
//  Custom CSS editor, & .css I/O.
// =========================================================

window.FLYING_LYRICS = window.FLYING_LYRICS || {};
window.FLYING_LYRICS.popup = window.FLYING_LYRICS.popup || {};

(() => {
    const MAX_SAVED_SKINS = 30;
    const isFirefox = typeof navigator !== 'undefined' && navigator.userAgent.includes('Firefox');

    function compressBannerFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = reject;
            reader.onload = () => {
                const img = new Image();
                img.onerror = reject;
                img.onload = () => {
                    const maxW = 360;
                    const scale = Math.min(1, maxW / img.width);
                    const canvas = document.createElement('canvas');
                    canvas.width = Math.round(img.width * scale);
                    canvas.height = Math.round(img.height * scale);
                    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                    resolve(canvas.toDataURL('image/jpeg', 0.72));
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
    }

    function triggerDownload(text, filename) {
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

    function createGalleryGroup(label) {
        const group = document.createElement('div');
        group.className = 'skin-gallery-group';
        const heading = document.createElement('span');
        heading.className = 'skin-gallery-group-label';
        heading.textContent = label;
        group.appendChild(heading);
        return group;
    }

    function sortSavedSkinsAlphabetically(skins) {
        return [...skins].sort((a, b) =>
            (a?.name || 'Saved Skin').localeCompare(
                b?.name || 'Saved Skin',
                undefined,
                { sensitivity: 'base', numeric: true }
            )
        );
    }

    window.FLYING_LYRICS.popup.initSkinsUI = function (initialItems) {
        const popup = window.FLYING_LYRICS.popup;
        const el = popup.el;
        const sanitize = window.FLYING_LYRICS.sanitizeSkinCss;
        const parseMeta = window.FLYING_LYRICS.parseSkinCssMetadata;

        let activePreset = initialItems.skinPreset || 'cyberpunk';
        let savedSkins = Array.isArray(initialItems.savedCustomSkins) ? [...initialItems.savedCustomSkins] : [];
        let customCss = initialItems.customSkinCss || '';
        let activeBannerData = '';
        let installedBannerObserver = null;
        let searchQuery = '';

        function matchesSkinQuery(query, ...fields) {
            const needle = (query || '').trim().toLowerCase();
            if (!needle) return true;
            return fields.some(val => (val || '').toLowerCase().includes(needle));
        }

        function resetInstalledBannerObserver() {
            if (installedBannerObserver) {
                installedBannerObserver.disconnect();
                installedBannerObserver = null;
            }
            if (typeof IntersectionObserver !== 'function' || !el.skinGalleryInstalled) return;
            installedBannerObserver = new IntersectionObserver((entries, obs) => {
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
                root: el.skinGalleryInstalled,
                rootMargin: '120px 0px',
                threshold: 0.01
            });
        }

        function showWarn(warnings) {
            if (!el.skinSanitizerWarn) return;
            if (warnings && warnings.length) {
                el.skinSanitizerWarn.textContent = warnings.join(' ');
                el.skinSanitizerWarn.classList.add('visible');
            } else {
                el.skinSanitizerWarn.textContent = '';
                el.skinSanitizerWarn.classList.remove('visible');
            }
        }

        function createTile(opts) {
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = `skin-banner-tile${opts.active ? ' active' : ''}`;
            if (opts.bgImage?.startsWith('https://') && typeof IntersectionObserver === 'function') {
                tile.dataset.banner = opts.bgImage;
            } else if (opts.bgImage) {
                tile.style.backgroundImage = `url("${opts.bgImage}")`;
            }
            if (opts.dashed) tile.style.borderStyle = 'dashed';

            const scrim = document.createElement('div');
            scrim.className = 'skin-banner-scrim';

            const meta = document.createElement('div');
            meta.className = 'skin-banner-meta';
            const title = document.createElement('div');
            title.className = 'skin-banner-title';
            title.textContent = opts.name;
            const sub = document.createElement('div');
            sub.className = 'skin-banner-sub';
            sub.textContent = opts.sub;
            meta.append(title, sub);

            const actions = document.createElement('div');
            actions.className = 'skin-banner-actions';
            if (opts.badge) {
                const badge = document.createElement('span');
                badge.className = 'skin-badge-pill';
                badge.textContent = opts.badge;
                actions.appendChild(badge);
            }

            if (opts.onDelete) {
                const del = document.createElement('span');
                del.className = 'skin-tile-del-btn';
                del.textContent = '✕';
                del.title = 'Delete saved skin';
                del.addEventListener('click', (e) => {
                    e.stopPropagation();
                    opts.onDelete();
                });
                actions.appendChild(del);
            }

            tile.append(scrim, meta, actions);
            tile.addEventListener('click', opts.onSelect);
            return tile;
        }

        function selectSavedSkin(slot) {
            activePreset = 'custom';
            customCss = slot.css || '';
            if (!slot.sourceUrl) {
                activeBannerData = slot.preview || '';
                if (el.skinCustomName) el.skinCustomName.value = slot.name || 'My Custom Skin';
                if (el.skinCssInput) el.skinCssInput.value = customCss;
            }
            popup.saveAndNotify({ skinPreset: 'custom', customSkinCss: customCss });
            renderInstalledGallery();
            updateDrawerVisibility();
        }

        function deleteSavedSkin(slot) {
            const wasActive = activePreset === 'custom' && customCss === slot.css;
            savedSkins = savedSkins.filter(s => s.id !== slot.id);
            if (!wasActive) {
                popup.saveAndNotify({ savedCustomSkins: savedSkins });
            } else {
                activePreset = 'cyberpunk';
                customCss = '';
                if (!slot.sourceUrl) {
                    activeBannerData = '';
                    if (el.skinCssInput) el.skinCssInput.value = '';
                    if (el.skinCustomName) el.skinCustomName.value = '';
                }
                popup.saveAndNotify({ savedCustomSkins: savedSkins, skinPreset: 'cyberpunk', customSkinCss: '' });
            }
            renderInstalledGallery();
            updateDrawerVisibility();
        }

        function buildSavedSkinTile(slot) {
            return createTile({
                name: slot.name || 'Saved Skin',
                sub: slot.author ? `by ${slot.author}` : (slot.sourceUrl ? 'Community Skin' : 'Custom Skin'),
                bgImage: slot.preview || '',
                active: activePreset === 'custom' && customCss === slot.css,
                onSelect: () => selectSavedSkin(slot),
                onDelete: () => deleteSavedSkin(slot)
            });
        }

        function buildCustomCssTile() {
            return createTile({
                name: '+ Custom CSS Skin',
                sub: 'Paste .css & upload banner',
                badge: '.css',
                bgImage: activeBannerData,
                dashed: true,
                active: activePreset === 'custom' && !savedSkins.some(s => s.css === customCss),
                onSelect: () => {
                    if (isDownloadedSkinActive()) customCss = el.skinCssInput?.value || '';
                    activePreset = 'custom';
                    popup.saveAndNotify({ skinPreset: 'custom', customSkinCss: customCss });
                    renderInstalledGallery();
                    updateDrawerVisibility();
                }
            });
        }

        function renderInstalledGallery() {
            if (!el.skinGalleryInstalled) return;
            el.skinGalleryInstalled.replaceChildren();
            resetInstalledBannerObserver();

            const matchedPresets = (popup.SKIN_PRESETS || []).filter(p => matchesSkinQuery(searchQuery, p.name, p.sub));
            if (matchedPresets.length > 0) {
                const presetsGroup = createGalleryGroup('Presets');
                matchedPresets.forEach(preset => {
                    presetsGroup.appendChild(createTile({
                        name: preset.name,
                        sub: preset.sub,
                        bgImage: preset.asset,
                        active: activePreset === preset.id,
                        onSelect: () => {
                            activePreset = preset.id;
                            popup.saveAndNotify({ skinPreset: preset.id });
                            renderInstalledGallery();
                            updateDrawerVisibility();
                        }
                    }));
                });
                el.skinGalleryInstalled.appendChild(presetsGroup);
            }

            const matchedSaved = sortSavedSkinsAlphabetically(savedSkins)
                .filter(slot => matchesSkinQuery(searchQuery, slot.name, slot.author));
            if (matchedSaved.length > 0) {
                const savedGroup = createGalleryGroup('Installed & Custom');
                matchedSaved.forEach(slot => {
                    const tile = buildSavedSkinTile(slot);
                    savedGroup.appendChild(tile);
                    if (installedBannerObserver && tile.dataset.banner) {
                        installedBannerObserver.observe(tile);
                    }
                });
                el.skinGalleryInstalled.appendChild(savedGroup);
            }

            if (searchQuery.trim() && matchedPresets.length === 0 && matchedSaved.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'skin-banner-sub';
                empty.style.padding = '8px 4px';
                empty.textContent = `No installed skins matching "${searchQuery.trim()}"`;
                el.skinGalleryInstalled.appendChild(empty);
                return;
            }

            if (!searchQuery.trim()) {
                el.skinGalleryInstalled.appendChild(buildCustomCssTile());
            }
        }

        function isDownloadedSkinActive() {
            return activePreset === 'custom' && savedSkins.some(s => !!s.sourceUrl && s.css === customCss);
        }

        function updateDrawerVisibility() {
            if (el.skinCustomDrawer) {
                el.skinCustomDrawer.classList.toggle('hidden', activePreset !== 'custom' || isDownloadedSkinActive());
            }
        }

        function upsertSavedSkin(skinObj) {
            const idx = savedSkins.findIndex(s => s.id === skinObj.id || (skinObj.sourceUrl && s.sourceUrl === skinObj.sourceUrl));
            if (idx >= 0) {
                savedSkins[idx] = skinObj;
            } else {
                savedSkins.unshift(skinObj);
                if (savedSkins.length > MAX_SAVED_SKINS) savedSkins = savedSkins.slice(0, MAX_SAVED_SKINS);
            }
            activePreset = 'custom';
            customCss = skinObj.css;
            if (!skinObj.sourceUrl) {
                activeBannerData = skinObj.preview || '';
                if (el.skinCustomName) el.skinCustomName.value = skinObj.name;
                if (el.skinCssInput) el.skinCssInput.value = customCss;
            }
            popup.saveAndNotify({ savedCustomSkins: savedSkins, skinPreset: 'custom', customSkinCss: customCss });
            renderInstalledGallery();
            updateDrawerVisibility();
        }

        const community = popup.createCommunityGalleryController({
            upsertSavedSkin,
            getSavedSkins: () => savedSkins
        });
        community.bindEvents();

        function applySearchQuery(query) {
            searchQuery = query || '';
            if (el.skinGallerySearchClear) {
                el.skinGallerySearchClear.classList.toggle('hidden', !searchQuery);
            }
            renderInstalledGallery();
            community.setSearchQuery(searchQuery);
        }

        function setSearchOpen(open) {
            el.skinGallerySearchRow?.classList.toggle('hidden', !open);
            el.skinGallerySearchBtn?.classList.toggle('active', open);
            if (open) {
                el.skinGallerySearchInput?.focus();
            } else {
                if (el.skinGallerySearchInput) el.skinGallerySearchInput.value = '';
                applySearchQuery('');
            }
        }

        if (el.skinGallerySearchBtn && el.skinGallerySearchRow) {
            el.skinGallerySearchBtn.addEventListener('click', () => {
                const isHidden = el.skinGallerySearchRow.classList.contains('hidden');
                setSearchOpen(isHidden);
            });
        }

        if (el.skinGallerySearchInput) {
            el.skinGallerySearchInput.addEventListener('input', (e) => {
                applySearchQuery(e.target.value);
            });
            el.skinGallerySearchInput.addEventListener('keydown', (e) => {
                if (e.key !== 'Escape') return;
                if (el.skinGallerySearchInput.value) {
                    el.skinGallerySearchInput.value = '';
                    applySearchQuery('');
                } else {
                    setSearchOpen(false);
                }
            });
        }

        if (el.skinGallerySearchClear) {
            el.skinGallerySearchClear.addEventListener('click', () => {
                if (el.skinGallerySearchInput) {
                    el.skinGallerySearchInput.value = '';
                    el.skinGallerySearchInput.focus();
                }
                applySearchQuery('');
            });
        }

        if (el.skinGalleryInstalledBtn && el.skinGalleryCommunityBtn) {
            const switchGallery = (tab) => {
                const isComm = tab === 'community';
                el.skinGalleryInstalled?.classList.toggle('hidden', isComm);
                el.skinGalleryCommunity?.classList.toggle('hidden', !isComm);
                el.skinGalleryInstalledBtn.classList.toggle('active', !isComm);
                el.skinGalleryCommunityBtn.classList.toggle('active', isComm);
                if (isComm) community.loadIndex(false);
            };
            el.skinGalleryInstalledBtn.addEventListener('click', () => switchGallery('installed'));
            el.skinGalleryCommunityBtn.addEventListener('click', () => switchGallery('community'));
        }

        if (el.btnSkinApplyCss && el.skinCssInput) {
            el.btnSkinApplyCss.addEventListener('click', () => {
                const { css, warnings } = sanitize ? sanitize(el.skinCssInput.value) : { css: el.skinCssInput.value, warnings: [] };
                showWarn(warnings);
                customCss = css;
                activePreset = 'custom';
                el.skinCssInput.value = css;
                popup.saveAndNotify({ skinPreset: 'custom', customSkinCss: css });
                renderInstalledGallery();
            });
        }

        if (el.btnSkinSaveSlot && el.skinCssInput) {
            el.btnSkinSaveSlot.addEventListener('click', () => {
                const raw = el.skinCssInput.value;
                const { css, warnings } = sanitize ? sanitize(raw) : { css: raw, warnings: [] };
                showWarn(warnings);
                if (!css.trim()) return;
                const meta = parseMeta ? parseMeta(raw) : { author: '' };
                upsertSavedSkin({
                    id: `custom-${Date.now()}`,
                    name: (el.skinCustomName?.value || 'My Custom Skin').trim(),
                    author: meta.author || '',
                    css,
                    preview: activeBannerData
                });
            });
        }

        if (el.btnSkinClearCss) {
            el.btnSkinClearCss.addEventListener('click', () => {
                customCss = '';
                activeBannerData = '';
                activePreset = 'cyberpunk';
                if (el.skinCssInput) el.skinCssInput.value = '';
                if (el.skinCustomName) el.skinCustomName.value = '';
                if (el.skinBannerFile) el.skinBannerFile.value = '';
                showWarn([]);
                popup.saveAndNotify({ skinPreset: 'cyberpunk', customSkinCss: '' });
                renderInstalledGallery();
                updateDrawerVisibility();
            });
        }

        if (el.skinBannerFile) {
            el.skinBannerFile.addEventListener('change', async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                    activeBannerData = await compressBannerFile(file);
                    renderInstalledGallery();
                } catch {}
            });
        }

        if (el.btnSkinImportCss && el.skinImportCssFile) {
            el.btnSkinImportCss.addEventListener('click', () => {
                if (!isFirefox) el.skinImportCssFile.click();
            });
            el.skinImportCssFile.addEventListener('change', (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                    const raw = String(reader.result || '');
                    const meta = parseMeta ? parseMeta(raw) : { name: '', preview: '' };
                    const { css, warnings } = sanitize ? sanitize(raw) : { css: raw, warnings: [] };
                    showWarn(warnings);
                    if (meta.name && el.skinCustomName) el.skinCustomName.value = meta.name;
                    if (meta.preview) activeBannerData = meta.preview;
                    if (el.skinCssInput) el.skinCssInput.value = css;
                    customCss = css;
                    activePreset = 'custom';
                    popup.saveAndNotify({ skinPreset: 'custom', customSkinCss: css });
                    renderInstalledGallery();
                    updateDrawerVisibility();
                };
                reader.readAsText(file);
            });
        }

        if (el.btnSkinExportCss && el.skinCssInput) {
            el.btnSkinExportCss.addEventListener('click', () => {
                const name = (el.skinCustomName?.value || 'flying-lyrics-skin').trim();
                const header = [`/* @name: ${name} */`];
                if (activeBannerData) header.push(`/* @preview: ${activeBannerData} */`);
                const content = `${header.join('\n')}\n${el.skinCssInput.value}`;
                triggerDownload(content, `${name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-') || 'skin'}.css`);
            });
        }

        if (el.btnSkinTemplateCss) {
            el.btnSkinTemplateCss.addEventListener('click', async () => {
                try {
                    const res = await fetch(chrome.runtime.getURL('src/content/skins/skin-template.css'));
                    const text = await res.text();
                    triggerDownload(text, 'flying-lyrics-skin-template.css');
                } catch {}
            });
        }

        if (el.skinCssInput) el.skinCssInput.value = isDownloadedSkinActive() ? '' : customCss;
        renderInstalledGallery();
        updateDrawerVisibility();
    };
})();
