(() => {
    const fl = window.FLYING_LYRICS;

    // ─────────────────────────────────────────────────────────────────────────────
    //  FLYING LYRICS — SKIN MODE RENDER TICK & ECO PACING (content script context)
    // ─────────────────────────────────────────────────────────────────────────────

    function scheduleSkinNextTick(delayMs) {
        const win = fl.pipWin;
        if (!win || win.closed) return;
        win.setTimeout(() => {
            if (fl.pipWin && !fl.pipWin.closed) {
                fl.pipWin.requestAnimationFrame(fl.renderLoop);
            }
        }, delayMs);
    }

    /**
     * Executes a single Skin Mode synchronization tick with small-window sleep,
     * diff-guarded DOM updates, and Eco Mode idle backoff.
     *
     * @param {Object} state - Player state from fl.getPlayerState()
     * @param {boolean} isWaitingState - True when waiting for music
     * @param {Object|null} trackMeta - Normalized metadata from fl.getCurrentTrackMetadata()
     * @param {string} nowTitle - Active track title
     * @param {string} nowArtist - Active track artist
     * @param {string} art - Active cover art URL
     */
    fl.runSkinTick = function (state, isWaitingState, trackMeta, nowTitle, nowArtist, art) {
        const win = fl.pipWin;
        if (!win || win.closed) return;

        const winW = win.innerWidth;
        const winH = win.innerHeight;
        if (winW > 0 && winH > 0 && (winW < 180 || winH < 220)) {
            scheduleSkinNextTick(500);
            return;
        }

        if (typeof fl.syncPipControls === 'function') {
            fl.syncPipControls(state, isWaitingState);
        }
        if (typeof fl.updateSkinTrackCard === 'function') {
            const album = trackMeta?.album || navigator.mediaSession?.metadata?.album || '';
            fl.updateSkinTrackCard({ title: nowTitle, artist: nowArtist, album }, nowTitle ? art : '');
        }

        let skinActiveIdx = fl.lyricLines.findIndex((l, i) =>
            state.currentTime >= l.time && (!fl.lyricLines[i + 1] || state.currentTime < fl.lyricLines[i + 1].time)
        );
        if (skinActiveIdx === -1) skinActiveIdx = 0;

        if (typeof fl.renderSkinLyrics === 'function') {
            fl.renderSkinLyrics(skinActiveIdx, isWaitingState);
        }

        const isIdle = state.paused || isWaitingState;
        if (typeof fl.syncSkinVisualizerState === 'function') {
            fl.syncSkinVisualizerState(!isIdle);
        }
        const delayMs = isIdle
            ? (fl.ecoMode ? 600 : 250)
            : (fl.ecoMode ? 150 : 100);
        scheduleSkinNextTick(delayMs);
    };
})();
