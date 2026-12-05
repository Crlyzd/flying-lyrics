(() => {
    const fl = window.FLYING_LYRICS;

    // ─────────────────────────────────────────────────────────────────────────────
    //  FLYING LYRICS — PIP CONTROLS & HOST PLAYER SYNCHRONIZATION
    // ─────────────────────────────────────────────────────────────────────────────

    const REPEAT_LABELS = { off: 'Repeat: Off', all: 'Repeat: All', one: 'Repeat: One' };
    const SHUFFLE_LABELS = { off: 'Shuffle: Off', on: 'Shuffle: On', smart: 'Shuffle: Smart' };

    let syncCache = null;

    fl.resetPipSyncCache = function () {
        syncCache = null;
    };

    function getSyncCache() {
        if (!syncCache || syncCache.sessionId !== fl.pipSessionId) {
            syncCache = {
                sessionId: fl.pipSessionId,
                seekerDisplay: null,
                seekerWidth: null,
                flState: null,
                timeCurrent: null,
                timeDuration: null,
                hasTrack: null,
                paused: null,
                likeDisabled: null,
                likePressed: null
            };
        }
        return syncCache;
    }

    function syncSkinShuffleBtn(shuffleBtn, shuffleState) {
        if (!shuffleBtn) return;
        const isDisabled = !shuffleState;
        if (shuffleBtn.disabled !== isDisabled) shuffleBtn.disabled = isDisabled;
        if (isDisabled) {
            if (shuffleBtn.dataset.shuffle) {
                delete shuffleBtn.dataset.shuffle;
                shuffleBtn.setAttribute('aria-pressed', 'false');
                shuffleBtn.title = 'Shuffle';
                if (fl.setButtonSvg && fl.ICON_SHUFFLE) fl.setButtonSvg(shuffleBtn, fl.ICON_SHUFFLE);
            }
            return;
        }
        if (shuffleBtn.dataset.shuffle !== shuffleState) {
            shuffleBtn.dataset.shuffle = shuffleState;
            shuffleBtn.setAttribute('aria-pressed', String(shuffleState !== 'off'));
            shuffleBtn.title = SHUFFLE_LABELS[shuffleState] || 'Shuffle';
            const icon = shuffleState === 'smart' ? fl.ICON_SHUFFLE_SMART : fl.ICON_SHUFFLE;
            if (fl.setButtonSvg && icon) fl.setButtonSvg(shuffleBtn, icon);
        }
    }

    function syncSkinRepeatBtn(repeatBtn, repeatState) {
        if (!repeatBtn) return;
        const isDisabled = !repeatState;
        if (repeatBtn.disabled !== isDisabled) repeatBtn.disabled = isDisabled;
        if (isDisabled) {
            if (repeatBtn.dataset.repeat) {
                delete repeatBtn.dataset.repeat;
                repeatBtn.setAttribute('aria-pressed', 'false');
                repeatBtn.title = 'Repeat';
                if (fl.setButtonSvg && fl.ICON_REPEAT) fl.setButtonSvg(repeatBtn, fl.ICON_REPEAT);
            }
            return;
        }
        if (repeatBtn.dataset.repeat !== repeatState) {
            repeatBtn.dataset.repeat = repeatState;
            repeatBtn.setAttribute('aria-pressed', String(repeatState !== 'off'));
            repeatBtn.title = REPEAT_LABELS[repeatState] || 'Repeat';
            const icon = repeatState === 'one' ? fl.ICON_REPEAT_ONE : fl.ICON_REPEAT;
            if (fl.setButtonSvg && icon) fl.setButtonSvg(repeatBtn, icon);
        }
    }

    function syncSkinLikeBtn(likeBtn, val, cache) {
        if (!likeBtn) return;
        const isDisabled = val === null || val === undefined;
        if (cache.likeDisabled !== isDisabled) {
            cache.likeDisabled = isDisabled;
            likeBtn.disabled = isDisabled;
        }
        if (isDisabled) return;
        const pressedStr = String(!!val);
        if (cache.likePressed !== pressedStr) {
            cache.likePressed = pressedStr;
            likeBtn.setAttribute('aria-pressed', pressedStr);
        }
    }

    function syncSkinShellState(state, isWaitingState, hasTrack, cache) {
        if (!fl.pipWin || fl.pipWin.closed) return { curTimeStr: null, durTimeStr: null, timeChanged: false };

        const nextFlState = isWaitingState ? 'waiting' : (state.paused ? 'paused' : 'playing');
        if (cache.flState !== nextFlState) {
            cache.flState = nextFlState;
            fl.pipWin.document.body.dataset.flState = nextFlState;
        }

        const curTimeStr = fl.formatTime(hasTrack ? state.currentTime : 0);
        const durTimeStr = fl.formatTime(hasTrack ? state.duration : 0);
        const timeChanged = curTimeStr !== cache.timeCurrent || durTimeStr !== cache.timeDuration;

        if (fl._els?.skinTimeCurrent && curTimeStr !== cache.timeCurrent) {
            cache.timeCurrent = curTimeStr;
            fl._els.skinTimeCurrent.textContent = curTimeStr;
        }
        if (fl._els?.skinTimeDuration && durTimeStr !== cache.timeDuration) {
            cache.timeDuration = durTimeStr;
            fl._els.skinTimeDuration.textContent = durTimeStr;
        }

        const adapter = fl.getActiveAdapter?.();
        syncSkinShuffleBtn(fl._els?.skinShuffleBtn, adapter?.getShuffleState?.());
        syncSkinLikeBtn(fl._els?.skinLikeBtn, adapter?.getLikeState?.(), cache);
        syncSkinRepeatBtn(fl._els?.skinRepeatBtn, adapter?.getRepeatState?.());
        return { timeChanged };
    }

    function resolveHostMuted() {
        const adapter = fl.getActiveAdapter?.();
        if (adapter) return adapter.isMuted();
        const media = fl.queryMedia('audio') || fl.queryMedia('video, audio');
        return media ? (media.muted || media.volume === 0) : false;
    }

    function syncPlayMuteButtons(state) {
        const ppBtn = fl._els?.ppBtn;
        if (ppBtn) {
            const targetState = state.paused ? 'paused' : 'playing';
            if (ppBtn.dataset.state !== targetState) {
                ppBtn.dataset.state = targetState;
                if (fl.setButtonSvg) fl.setButtonSvg(ppBtn, state.paused ? fl.ICON_PLAY : fl.ICON_PAUSE);
            }
        }

        const muteBtn = fl._els?.muteBtn;
        if (muteBtn) {
            const isMuted = resolveHostMuted();
            const targetMuteState = isMuted ? 'muted' : 'unmuted';
            if (muteBtn.dataset.state !== targetMuteState) {
                muteBtn.dataset.state = targetMuteState;
                if (fl.setButtonSvg) fl.setButtonSvg(muteBtn, isMuted ? fl.ICON_VOL_MUTE : fl.ICON_VOL_HIGH);
            }
        }
    }

    function syncDomPipControls(state, isWaitingState, hasTrack) {
        const cache = getSyncCache();
        const seekerContainer = fl._els?.seekerContainer;
        const uiContainer = seekerContainer?.parentElement;
        if (uiContainer && !isWaitingState && uiContainer.style.getPropertyValue('--vibrant-color')) {
            uiContainer.style.removeProperty('--vibrant-color');
        }

        const nextDisplay = (fl.activePipType === 'skin' || hasTrack) ? 'block' : 'none';
        if (seekerContainer && cache.seekerDisplay !== nextDisplay) {
            cache.seekerDisplay = nextDisplay;
            seekerContainer.style.display = nextDisplay;
        }

        let skinTimeChanged = false;
        if (fl.activePipType === 'skin') {
            ({ timeChanged: skinTimeChanged } = syncSkinShellState(state, isWaitingState, hasTrack, cache));
        }

        const seeker = fl._els?.seeker;
        if (seeker) {
            const isSkinEcoPlaying = fl.activePipType === 'skin' && fl.ecoMode && !state.paused;
            const shouldUpdateSeeker = !isSkinEcoPlaying || skinTimeChanged ||
                cache.hasTrack !== hasTrack || cache.paused !== state.paused || cache.seekerWidth === null;
            if (shouldUpdateSeeker) {
                const pct = (hasTrack && state.duration > 0) ? Math.min(100, Math.max(0, (state.currentTime / state.duration) * 100)) : 0;
                const nextWidth = `${fl.ecoMode ? pct.toFixed(1) : pct.toFixed(2)}%`;
                if (cache.seekerWidth !== nextWidth) {
                    cache.seekerWidth = nextWidth;
                    seeker.style.width = nextWidth;
                }
            }
        }
        cache.hasTrack = hasTrack;
        cache.paused = state.paused;

        syncPlayMuteButtons(state);
    }

    /**
     * Synchronizes PiP player controls (play/pause, mute, seeker) and Video PiP
     * stream playback state with the active media playback state.
     *
     * @param {Object} state - Media playback state from fl.getPlayerState()
     * @param {boolean} isWaitingState - True if waiting for music / loading placeholder
     */
    fl.syncPipControls = function (state, isWaitingState) {
        const hasTrack = fl.currentTrack &&
            fl.currentTrack !== "" &&
            !((fl.lyricLines.length === 1 && (fl.lyricLines[0].text === "Waiting for music..." || fl.lyricLines[0].isWaitingPlaceholder)) || (state.paused && state.duration <= 5));

        if (hasTrack && !state.paused) {
            const nowTick = performance.now();
            if (fl.lastActiveTickMs) {
                const deltaMs = nowTick - fl.lastActiveTickMs;
                if (typeof fl.accumulateListeningTime === 'function') fl.accumulateListeningTime(deltaMs);
            }
            fl.lastActiveTickMs = nowTick;
        } else {
            fl.lastActiveTickMs = null;
        }

        if (fl.activePipType !== 'video') {
            syncDomPipControls(state, isWaitingState, hasTrack);
            return;
        }

        const video = document.getElementById('fl-video-pip-element');
        if (!video) return;

        const timeSinceLaunch = performance.now() - (fl.pipLaunchTime || 0);
        const gracePeriodOver = timeSinceLaunch > 400;
        const isBgLoading = fl.canvasBgImageUrl && !fl.canvasBgImage;
        const absScrollDelta = Math.abs(fl.targetScroll - fl.scrollPos);
        const isAnimating = absScrollDelta >= 0.5;
        const shouldPauseVideo = state.paused && !isWaitingState && !isBgLoading && !fl.needsLayoutUpdate && !isAnimating && !fl.needsVideoFramePush;

        if (gracePeriodOver && shouldPauseVideo !== video.paused) {
            if (shouldPauseVideo) {
                fl.ignoreVideoPauseEvent = true;
                video.pause();
            } else {
                fl.ignoreVideoPlayEvent = true;
                video.play().catch(() => { fl.ignoreVideoPlayEvent = false; });
            }
        } else if (!gracePeriodOver && video.paused) {
            fl.ignoreVideoPlayEvent = true;
            video.play().catch(() => { fl.ignoreVideoPlayEvent = false; });
        }

        const isMuted = resolveHostMuted();
        if (fl.lastHostMutedState === undefined || isMuted !== fl.lastHostMutedState) {
            fl.lastHostMutedState = isMuted;
            if (video.muted !== isMuted) {
                fl.ignoreVideoVolumeEvent = true;
                video.muted = isMuted;
            }
        }
    };

})();
