// =========================================================
//  popup-skins.js
//  Skin Gallery coordinator, Custom CSS editor, & .css I/O.
//  Depends on: popup-skins-gallery.js, popup-skins-community.js
// =========================================================

window.FLYING_LYRICS = window.FLYING_LYRICS || {};
window.FLYING_LYRICS.popup = window.FLYING_LYRICS.popup || {};

(() => {
    const isFirefox = typeof navigator !== 'undefined' && navigator.userAgent.includes('Firefox');

    window.FLYING_LYRICS.popup.initSkinsUI = function (initialItems, options = {}) {
        const popup = window.FLYING_LYRICS.popup;
        const el = popup.el;
        const storage = window.FLYING_LYRICS.storage;
        const gallery = popup.skinGallery;
        const sanitize = window.FLYING_LYRICS.sanitizeSkinCss;
        const parseMeta = window.FLYING_LYRICS.parseSkinCssMetadata;
        const maxSavedSkins = popup.MAX_SAVED_SKINS || 30;

        const rawPreset = initialItems.skinPreset || 'cyberpunk';
        let savedSkins = Array.isArray(initialItems.savedCustomSkins) ? [...initialItems.savedCustomSkins] : [];
        let customCss = initialItems.customSkinCss || '';
        let activePreset = (rawPreset === 'custom' && !customCss.trim()) ? 'cyberpunk' : rawPreset;
        let isCustomDraftOpen = false;
        let activeBannerData = '';
        let installedBannerObserver = null;
        let searchQuery = '';
        let activeImportOpId = 0;
        let isSavingSkin = false;
        let hasLoadedCommunity = false;

        const isCommunityTabActive = () => Boolean(el.skinGalleryCommunityBtn?.classList.contains('active'));
        const isDownloadedSkinActive = () => activePreset === 'custom' && savedSkins.some(s => !!s.sourceUrl && s.css === customCss);
        const isLowQualityAssetsEnabled = () => Boolean(el.toggleSkinLowQuality?.checked);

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

        function updateDrawerVisibility() {
            if (el.skinCustomDrawer) {
                const showCustom = (activePreset === 'custom' && !isDownloadedSkinActive()) || isCustomDraftOpen;
                el.skinCustomDrawer.classList.toggle('hidden', !showCustom);
            }
        }

        function renderGallery() {
            if (installedBannerObserver) {
                installedBannerObserver.disconnect();
            }
            installedBannerObserver = gallery.createBannerObserver(el.skinGalleryInstalled);
            gallery.renderInstalledGallery({
                el,
                presets: popup.SKIN_PRESETS || [],
                activePreset,
                savedSkins,
                customCss,
                activeBannerData,
                searchQuery,
                maxSavedSkins,
                observer: installedBannerObserver,
                onSelectPreset: selectPresetSkin,
                onSelectSaved: selectSavedSkin,
                onDeleteSaved: deleteSavedSkin,
                onSelectCustom: selectCustomCssMode
            });
        }

        function selectPresetSkin(preset) {
            activeImportOpId++;
            isCustomDraftOpen = false;
            activePreset = preset.id;
            popup.saveAndNotify({ skinPreset: preset.id });
            renderGallery();
            updateDrawerVisibility();
        }

        function selectSavedSkin(slot) {
            activeImportOpId++;
            isCustomDraftOpen = false;
            activePreset = 'custom';
            customCss = slot.css || '';
            if (!slot.sourceUrl) {
                activeBannerData = slot.preview || '';
                if (el.skinCustomName) el.skinCustomName.value = slot.name || 'My Custom Skin';
                if (el.skinCssInput) el.skinCssInput.value = customCss;
            }
            popup.saveAndNotify({ skinPreset: 'custom', customSkinCss: customCss });
            renderGallery();
            updateDrawerVisibility();
        }

        function selectCustomCssMode() {
            const draftCss = isDownloadedSkinActive() ? (el.skinCssInput?.value || '') : customCss;
            if (!draftCss.trim()) {
                isCustomDraftOpen = true;
                updateDrawerVisibility();
                el.skinCssInput?.focus();
                return;
            }
            customCss = draftCss;
            isCustomDraftOpen = false;
            activePreset = 'custom';
            popup.saveAndNotify({ skinPreset: 'custom', customSkinCss: customCss });
            renderGallery();
            updateDrawerVisibility();
        }

        function deleteSavedSkin(slot) {
            const wasActive = activePreset === 'custom' && customCss === slot.css;
            savedSkins = savedSkins.filter(s => s.id !== slot.id);
            if (savedSkins.length < maxSavedSkins) {
                gallery.hideLimitBanner(el);
            }
            if (!wasActive) {
                popup.saveAndNotify({ savedCustomSkins: savedSkins });
            } else {
                isCustomDraftOpen = false;
                activePreset = 'cyberpunk';
                customCss = '';
                if (!slot.sourceUrl) {
                    activeBannerData = '';
                    if (el.skinCssInput) el.skinCssInput.value = '';
                    if (el.skinCustomName) el.skinCustomName.value = '';
                }
                popup.saveAndNotify({ savedCustomSkins: savedSkins, skinPreset: 'cyberpunk', customSkinCss: '' });
            }
            renderGallery();
            updateDrawerVisibility();
            community.refreshList?.();
        }

        function saveSkinChangesAsync(changes) {
            return new Promise((resolve) => {
                popup.saveAndNotify(changes, (err) => resolve(err || null));
            });
        }

        function commitSavedSkin(nextSavedSkins, skinObj) {
            activeImportOpId++;
            isCustomDraftOpen = false;
            savedSkins = nextSavedSkins;
            activePreset = 'custom';
            customCss = skinObj.css;
            if (!skinObj.sourceUrl) {
                activeBannerData = skinObj.preview || '';
                if (el.skinCustomName) el.skinCustomName.value = skinObj.name;
                if (el.skinCssInput) el.skinCssInput.value = customCss;
            }
            gallery.hideLimitBanner(el);
            renderGallery();
            updateDrawerVisibility();
            community.refreshList?.();
        }

        async function upsertSavedSkin(skinObj) {
            if (isSavingSkin) return false;
            const idx = savedSkins.findIndex(
                s => s.id === skinObj.id || (skinObj.sourceUrl && s.sourceUrl === skinObj.sourceUrl)
            );
            if (idx === -1 && savedSkins.length >= maxSavedSkins) {
                const msg = `Gallery full (${maxSavedSkins}/${maxSavedSkins}) — remove a skin in Installed to add more.`;
                gallery.showLimitBanner(el, msg, isCommunityTabActive());
                return false;
            }

            const nextSavedSkins = [...savedSkins];
            if (idx >= 0) nextSavedSkins[idx] = skinObj;
            else nextSavedSkins.unshift(skinObj);

            let err = null;
            isSavingSkin = true;
            try {
                err = await saveSkinChangesAsync({
                    savedCustomSkins: nextSavedSkins,
                    skinPreset: 'custom',
                    customSkinCss: skinObj.css
                });
            } finally {
                isSavingSkin = false;
            }

            if (err) {
                const quotaMsg = 'Storage limit reached — remove a skin in Installed to free space.';
                gallery.showLimitBanner(el, quotaMsg, isCommunityTabActive());
                if (!el.skinCustomDrawer?.classList.contains('hidden')) showWarn([quotaMsg]);
                return false;
            }

            commitSavedSkin(nextSavedSkins, skinObj);
            return true;
        }

        const community = popup.createCommunityGalleryController({
            upsertSavedSkin,
            getSavedSkins: () => savedSkins,
            isLowQualityAssetsEnabled
        });
        community.bindEvents();

        function applySearchQuery(query) {
            searchQuery = query || '';
            el.skinGallerySearchClear?.classList.toggle('hidden', !searchQuery);
            renderGallery();
            community.setSearchQuery(searchQuery);
        }

        function setSearchOpen(open) {
            el.skinGallerySearchRow?.classList.toggle('hidden', !open);
            el.skinGallerySearchBtn?.classList.toggle('active', open);
            if (open) {
                el.skinGallerySearchInput?.focus();
                return;
            }
            if (el.skinGallerySearchInput) el.skinGallerySearchInput.value = '';
            applySearchQuery('');
        }

        function switchGallery(tab, opts = {}) {
            const { persist = true, shouldLoad = true } = opts;
            const isComm = tab === 'community';
            el.skinGalleryInstalled?.classList.toggle('hidden', isComm);
            el.skinGalleryCommunity?.classList.toggle('hidden', !isComm);
            el.skinGalleryInstalledBtn?.classList.toggle('active', !isComm);
            el.skinGalleryCommunityBtn?.classList.toggle('active', isComm);
            gallery.syncLimitBannerManageBtn(el, isComm);
            if (persist && storage) {
                storage.set({ lastSkinGalleryTab: isComm ? 'community' : 'installed' });
            }
            if (isComm && shouldLoad) {
                hasLoadedCommunity = true;
                community.loadIndex(false);
            }
        }

        popup.ensureCommunitySkinsLoaded = function () {
            if (isCommunityTabActive() && !hasLoadedCommunity) {
                hasLoadedCommunity = true;
                community.loadIndex(false);
            }
        };

        async function handleImportCssFile(file) {
            const opId = ++activeImportOpId;
            try {
                const raw = await popup.readSkinCssFile(file);
                if (opId !== activeImportOpId) return;
                const opt = isLowQualityAssetsEnabled() && typeof popup.optimizeSkinCssAssets === 'function'
                    ? await popup.optimizeSkinCssAssets(raw)
                    : { css: raw };
                if (opId !== activeImportOpId) return;
                const processedCss = opt.css;
                const meta = parseMeta ? parseMeta(processedCss) : { name: '', preview: '' };
                const { css, warnings } = sanitize ? sanitize(processedCss) : { css: processedCss, warnings: [] };
                if (!css.trim()) {
                    showWarn(warnings.length ? warnings : ['Imported file contains no valid CSS rules.']);
                    return;
                }
                showWarn(warnings);
                if (meta.name && el.skinCustomName) el.skinCustomName.value = meta.name;
                if (meta.preview) activeBannerData = meta.preview;
                if (el.skinCssInput) el.skinCssInput.value = css;
                isCustomDraftOpen = false;
                customCss = css;
                activePreset = 'custom';
                popup.saveAndNotify({ skinPreset: 'custom', customSkinCss: css });
                renderGallery();
                updateDrawerVisibility();
            } catch (err) {
                if (opId === activeImportOpId) {
                    showWarn([err?.message || 'Failed to import CSS file.']);
                }
            }
        }

        function bindGalleryControls() {
            el.toggleSkinLowQuality?.addEventListener('change', () => {
                popup.saveAndNotify({ skinLowQualityAssets: el.toggleSkinLowQuality.checked });
            });
            el.skinLimitManageBtn?.addEventListener('click', () => {
                switchGallery('installed');
                gallery.scrollToSavedGroup(el);
            });
            el.skinLimitDismissBtn?.addEventListener('click', () => gallery.hideLimitBanner(el));
            el.skinGallerySearchBtn?.addEventListener('click', () => {
                setSearchOpen(Boolean(el.skinGallerySearchRow?.classList.contains('hidden')));
            });
            el.skinGallerySearchInput?.addEventListener('input', (e) => applySearchQuery(e.target.value));
            el.skinGallerySearchInput?.addEventListener('keydown', (e) => {
                if (e.key !== 'Escape') return;
                if (el.skinGallerySearchInput.value) {
                    el.skinGallerySearchInput.value = '';
                    applySearchQuery('');
                } else {
                    setSearchOpen(false);
                }
            });
            el.skinGallerySearchClear?.addEventListener('click', () => {
                if (el.skinGallerySearchInput) {
                    el.skinGallerySearchInput.value = '';
                    el.skinGallerySearchInput.focus();
                }
                applySearchQuery('');
            });
            el.skinGalleryInstalledBtn?.addEventListener('click', () => switchGallery('installed'));
            el.skinGalleryCommunityBtn?.addEventListener('click', () => switchGallery('community'));
        }

        async function handleSaveSlotClick() {
            if (isSavingSkin || !el.skinCssInput) return;
            const raw = el.skinCssInput.value;
            const { css, warnings } = sanitize ? sanitize(raw) : { css: raw, warnings: [] };
            showWarn(warnings);
            if (!css.trim()) return;
            const meta = parseMeta ? parseMeta(raw) : { author: '' };
            el.btnSkinSaveSlot.disabled = true;
            try {
                await upsertSavedSkin({
                    id: `custom-${Date.now()}`,
                    name: (el.skinCustomName?.value || 'My Custom Skin').trim(),
                    author: meta.author || '',
                    css,
                    preview: activeBannerData
                });
            } finally {
                el.btnSkinSaveSlot.disabled = false;
            }
        }

        function bindCustomCssActions() {
            if (el.btnSkinApplyCss && el.skinCssInput) {
                el.btnSkinApplyCss.addEventListener('click', () => {
                    const { css, warnings } = sanitize ? sanitize(el.skinCssInput.value) : { css: el.skinCssInput.value, warnings: [] };
                    if (!css.trim()) {
                        showWarn(warnings.length ? warnings : ['Enter or import CSS before applying a custom skin.']);
                        return;
                    }
                    showWarn(warnings);
                    isCustomDraftOpen = false;
                    customCss = css;
                    activePreset = 'custom';
                    el.skinCssInput.value = css;
                    popup.saveAndNotify({ skinPreset: 'custom', customSkinCss: css });
                    renderGallery();
                    updateDrawerVisibility();
                });
            }
            if (el.btnSkinSaveSlot && el.skinCssInput) {
                el.btnSkinSaveSlot.addEventListener('click', handleSaveSlotClick);
            }
            el.btnSkinClearCss?.addEventListener('click', () => {
                activeImportOpId++;
                isCustomDraftOpen = false;
                customCss = '';
                activeBannerData = '';
                activePreset = 'cyberpunk';
                if (el.skinCssInput) el.skinCssInput.value = '';
                if (el.skinCustomName) el.skinCustomName.value = '';
                if (el.skinBannerFile) el.skinBannerFile.value = '';
                showWarn([]);
                popup.saveAndNotify({ skinPreset: 'cyberpunk', customSkinCss: '' });
                renderGallery();
                updateDrawerVisibility();
            });
        }

        function bindCustomCssFileIO() {
            el.skinBannerFile?.addEventListener('change', async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                    activeBannerData = await popup.compressBannerFile(file);
                    renderGallery();
                } catch {}
            });
            if (el.btnSkinImportCss && el.skinImportCssFile) {
                el.btnSkinImportCss.addEventListener('click', () => { if (!isFirefox) el.skinImportCssFile.click(); });
                el.skinImportCssFile.addEventListener('change', (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) handleImportCssFile(file);
                });
            }
            if (el.btnSkinExportCss && el.skinCssInput) {
                el.btnSkinExportCss.addEventListener('click', () => {
                    const name = (el.skinCustomName?.value || 'flying-lyrics-skin').trim();
                    const header = [`/* @name: ${name} */`];
                    if (activeBannerData) header.push(`/* @preview: ${activeBannerData} */`);
                    const content = `${header.join('\n')}\n${el.skinCssInput.value}`;
                    popup.triggerCssDownload(content, `${name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-') || 'skin'}.css`);
                });
            }
            el.btnSkinTemplateCss?.addEventListener('click', async () => {
                try {
                    const res = await fetch(chrome.runtime.getURL('src/content/skins/skin-template.css'));
                    popup.triggerCssDownload(await res.text(), 'flying-lyrics-skin-template.css');
                } catch {}
            });
        }

        bindGalleryControls();
        bindCustomCssActions();
        bindCustomCssFileIO();
        if (el.skinCssInput) el.skinCssInput.value = isDownloadedSkinActive() ? '' : customCss;
        renderGallery();
        updateDrawerVisibility();
        const initialGalleryTab = initialItems.lastSkinGalleryTab === 'community' ? 'community' : 'installed';
        switchGallery(initialGalleryTab, {
            persist: false,
            shouldLoad: Boolean(options.isSkinsViewVisible)
        });
    };
})();
