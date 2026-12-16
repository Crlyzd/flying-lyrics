(() => {
    const fl = window.FLYING_LYRICS;

    let resizeTimeout = null;
    const MIN_VALID_PIP_DIM = 120;
    const DPI_CHANGE_COOLDOWN_MS = 1000;

    function clearPendingResizeSave() {
        if (resizeTimeout) {
            clearTimeout(resizeTimeout);
            resizeTimeout = null;
        }
    }

    /**
     * Persists the latest user-chosen viewport dimensions for the active PiP mode.
     */
    function saveWindowSize(win, mode, w, h) {
        if (w < MIN_VALID_PIP_DIM || h < MIN_VALID_PIP_DIM) return;
        clearPendingResizeSave();
        resizeTimeout = setTimeout(() => {
            resizeTimeout = null;
            if (!win || win.closed || win !== fl.pipWin) return;
            const widthKey = mode === 'skin' ? 'lastSkinPipWidth' : 'lastPipWidth';
            const heightKey = mode === 'skin' ? 'lastSkinPipHeight' : 'lastPipHeight';
            fl[widthKey] = w;
            fl[heightKey] = h;
            if (typeof FLYING_LYRICS?.storage?.set === 'function') {
                FLYING_LYRICS.storage.set({ [widthKey]: w, [heightKey]: h });
            }
        }, 500);
    }

    /**
     * Returns saved dimensions isolated per PiP mode so larger modes never inflate Standard Mode.
     */
    function getSavedSize(mode) {
        if (mode === 'skin') {
            return {
                pipWidth: Math.max(fl.lastSkinPipWidth || 320, 320),
                pipHeight: Math.max(fl.lastSkinPipHeight || 460, 460)
            };
        }
        if (mode === 'window') {
            return {
                pipWidth: Math.max(fl.lastWindowPipWidth || 360, 280),
                pipHeight: Math.max(fl.lastWindowPipHeight || 480, 300)
            };
        }
        return {
            pipWidth: fl.lastPipWidth || 200,
            pipHeight: fl.lastPipHeight || 250
        };
    }

    /**
     * Attaches a resize listener after initial window setup while ignoring cross-monitor DPI changes.
     */
    function attachPipResizeWatcher(activeWin, mode) {
        let lastDpr = activeWin.devicePixelRatio || 1;
        let ignoreUntil = 0;

        const onResize = () => {
            if (fl.pipWin !== activeWin || activeWin.closed) return;
            const currentDpr = activeWin.devicePixelRatio || 1;
            if (Math.abs(currentDpr - lastDpr) > 0.01) {
                lastDpr = currentDpr;
                ignoreUntil = performance.now() + DPI_CHANGE_COOLDOWN_MS;
                clearPendingResizeSave();
                return;
            }
            if (performance.now() < ignoreUntil) return;
            saveWindowSize(activeWin, mode, activeWin.innerWidth, activeWin.innerHeight);
        };

        // Keep 2000ms settle delay so initial browser-chrome setup sizes are never saved
        setTimeout(() => {
            if (fl.pipWin === activeWin && !activeWin.closed) {
                activeWin.addEventListener('resize', onResize);
            }
        }, 2000);
    }

    fl.launchPip = async function () {
        const hasDocPip = typeof window !== 'undefined' && !!window.documentPictureInPicture?.requestWindow;
        if (fl.pipMode === 'window') {
            await fl.launchWindowPip();
        } else if (fl.pipMode === 'skin' && hasDocPip) {
            await fl.launchSkinPip();
        } else if (fl.pipMode === 'video' || !hasDocPip) {
            await fl.launchVideoPip();
        } else {
            await fl.launchDocumentPip();
        }
    };

    fl.launchWindowPip = async function () {
        const size = getSavedSize('window');
        try {
            chrome.runtime.sendMessage({
                type: 'OPEN_PIP_WINDOW',
                payload: {
                    width: size.pipWidth,
                    height: size.pipHeight
                }
            });
            fl.activePipType = 'window';
            fl.hasAutoLaunched = true;
        } catch (e) {
            console.warn("Failed to open pop-out window:", e);
        }
    };

    fl.launchDocumentPip = async function () {
        if (!window.documentPictureInPicture) {
            await fl.launchVideoPip();
            return;
        }
        if (fl.isLaunchingPip || window.documentPictureInPicture.window) return;
        fl.isLaunchingPip = true;

        try {
            fl.pipLaunchTime = performance.now();
            const size = getSavedSize('document');
            fl.pipWin = await window.documentPictureInPicture.requestWindow({
                width: size.pipWidth,
                height: size.pipHeight,
                preferInitialWindowPlacement: true
            });
            fl.activePipType = 'document';
            fl.pipSessionId = (fl.pipSessionId || 0) + 1;
            fl.hasAutoLaunched = true;

            // --- SANITIZE PIP WINDOW (Fixes Spotify white background bleed) ---
            fl.pipWin.document.head.replaceChildren();
            fl.pipWin.document.documentElement.removeAttribute('style');
            fl.pipWin.document.documentElement.removeAttribute('class');
            fl.pipWin.document.body.removeAttribute('style');
            fl.pipWin.document.body.removeAttribute('class');

            const link = fl.pipWin.document.createElement('link');
            link.rel = 'stylesheet';
            link.href = chrome.runtime.getURL('src/content/styles.css');
            fl.pipWin.document.head.appendChild(link);

            try {
                const primaryFont = fl.userFontFamily.split(',')[0].replace(/['"]/g, '').trim();

                const systemFonts = ['sans-serif', 'serif', 'monospace', 'segoe ui', 'arial', 'helvetica'];
                if (!systemFonts.includes(primaryFont.toLowerCase())) {
                    const formattedFontName = primaryFont.replace(/ /g, '+');
                    const fontLink = fl.pipWin.document.createElement('link');
                    fontLink.rel = 'stylesheet';
                    fontLink.href = `https://fonts.googleapis.com/css2?family=${formattedFontName}:ital,wght@0,400;0,600;0,700;1,600&display=swap`;
                    fl.pipWin.document.head.appendChild(fontLink);

                    await fl.pipWin.document.fonts.ready;
                }
            } catch (err) {
                console.warn("Failed to load Google Font, falling back to system fonts:", err);
            }

            fl.injectStructure();
            fl._refreshEls(); // OPT-4: pre-cache DOM element refs for the render loop
            fl.applyVisualSettings();

            // Reset session state so the render loop always detects the
            // current track as "new" on the first tick
            fl.currentTrack = "";
            fl.lastExtractedArt = "";
            fl._mediaEl = null;
            fl.scrollPos = 0;
            fl.targetScroll = 0;
            fl.canvasBgImage = null;       // clear stale art from previous session
            fl.canvasBgImageUrl = "";
            fl.lastHostMutedState = undefined;

            // Pre-warm palette extraction immediately so colors are ready by the time
            // the first frame renders. Without this, fl.currentPalette.raw is undefined
            // for the first 1-3s, causing a dark background and wrong lyric text color.
            const preWarmArt = fl.getCoverArt();
            if (preWarmArt) {
                fl.extractPalette(preWarmArt);
            }

            const activeWin = fl.pipWin;
            attachPipResizeWatcher(activeWin, 'document');

            fl.pipWin.addEventListener('pagehide', () => {
                clearPendingResizeSave();
                fl.pipWin = null;
                fl.activePipType = null;
                fl.canvas = null;
                fl.ctx = null;
                fl.lastW = -1;
                fl.lastH = -1;
            });

            fl.pipWin.requestAnimationFrame(fl.renderLoop);
        } catch (e) {
            console.warn("Document PiP Launch Failed:", e);
        } finally {
            setTimeout(() => { fl.isLaunchingPip = false; }, 500);
        }
    };

    function setupSkinDocument(win) {
        const doc = win.document;
        doc.head.replaceChildren();
        doc.documentElement.removeAttribute('style');
        doc.documentElement.removeAttribute('class');
        doc.body.removeAttribute('style');
        doc.body.removeAttribute('class');

        const baseLink = doc.createElement('link');
        baseLink.rel = 'stylesheet';
        baseLink.href = chrome.runtime.getURL('src/content/skins/skin-base.css');
        doc.head.appendChild(baseLink);

        if (typeof fl.resetSkinLyricsCache === 'function') fl.resetSkinLyricsCache();
        if (typeof fl.resetSkinCardCache === 'function') fl.resetSkinCardCache();
        if (typeof fl.injectSkinStructure === 'function') fl.injectSkinStructure();
        if (typeof fl.applySkinTheme === 'function') fl.applySkinTheme();
        fl._refreshEls();
    }

    fl.launchSkinPip = async function () {
        if (!window.documentPictureInPicture) {
            await fl.launchVideoPip();
            return;
        }
        if (fl.isLaunchingPip || window.documentPictureInPicture.window) return;
        fl.isLaunchingPip = true;

        try {
            fl.pipLaunchTime = performance.now();
            const size = getSavedSize('skin');
            fl.pipWin = await window.documentPictureInPicture.requestWindow({
                width: size.pipWidth,
                height: size.pipHeight,
                preferInitialWindowPlacement: true
            });
            fl.activePipType = 'skin';
            fl.pipSessionId = (fl.pipSessionId || 0) + 1;
            fl.hasAutoLaunched = true;

            setupSkinDocument(fl.pipWin);
            fl.currentTrack = '';
            fl._mediaEl = null;

            const activeWin = fl.pipWin;
            attachPipResizeWatcher(activeWin, 'skin');

            fl.pipWin.addEventListener('pagehide', () => {
                clearPendingResizeSave();
                if (typeof fl.stopSkinVisualizer === 'function') fl.stopSkinVisualizer();
                fl.pipWin = null;
                fl.activePipType = null;
                fl._els = null;
            });

            fl.pipWin.requestAnimationFrame(fl.renderLoop);
            if (typeof fl.startSkinVisualizer === 'function') fl.startSkinVisualizer();
        } catch (e) {
            console.warn("Skin PiP Launch Failed:", e);
        } finally {
            setTimeout(() => { fl.isLaunchingPip = false; }, 500);
        }
    };
})();

