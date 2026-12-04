(() => {
    const fl = window.FLYING_LYRICS;

    // ─────────────────────────────────────────────────────────────────────────────
    //  FLYING LYRICS — PIP CONTROLS & HOST PLAYER SYNCHRONIZATION
    // ─────────────────────────────────────────────────────────────────────────────

    const REPEAT_LABELS = { off: 'Repeat: Off', all: 'Repeat: All', one: 'Repeat: One' };
    const SHUFFLE_LABELS = { off: 'Shuffle: Off', on: 'Shuffle: On', smart: 'Shuffle: Smart' };

    function syncSkinShuffleBtn(shuffleBtn, shuffleState) {
        if (!shuffleBtn) return;
        if (!shuffleState) {
            shuffleBtn.disabled = true;
            if (shuffleBtn.dataset.shuffle) {
                delete shuffleBtn.dataset.shuffle;
                shuffleBtn.setAttribute('aria-pressed', 'false');
                shuffleBtn.title = 'Shuffle';
                if (fl.setButtonSvg && fl.ICON_SHUFFLE) fl.setButtonSvg(shuffleBtn, fl.ICON_SHUFFLE);
            }
            return;
        }
        shuffleBtn.disabled = false;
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
        if (!repeatState) {
            repeatBtn.disabled = true;
            if (repeatBtn.dataset.repeat) {
                delete repeatBtn.dataset.repeat;
                repeatBtn.setAttribute('aria-pressed', 'false');
                repeatBtn.title = 'Repeat';
                if (fl.setButtonSvg && fl.ICON_REPEAT) fl.setButtonSvg(repeatBtn, fl.ICON_REPEAT);
            }
            return;
        }
        repeatBtn.disabled = false;
        if (repeatBtn.dataset.repeat !== repeatState) {
            repeatBtn.dataset.repeat = repeatState;
            repeatBtn.setAttribute('aria-pressed', String(repeatState !== 'off'));
            repeatBtn.title = REPEAT_LABELS[repeatState] || 'Repeat';
            const icon = repeatState === 'one' ? fl.ICON_REPEAT_ONE : fl.ICON_REPEAT;
            if (fl.setButtonSvg && icon) fl.setButtonSvg(repeatBtn, icon);
        }
    }

    /**
     * Synchronizes PiP player controls (play/pause, mute, seeker) and Video PiP
     * stream playback state with the active media playback state.
     *
     * @param {Object} state - Media playback state from fl.getPlayerState()
     * @param {boolean} isWaitingState - True if waiting for music / loading placeholder
     */
    fl.syncPipControls = function (state, isWaitingState) {
        const seekerContainer = fl._els?.seekerContainer;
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
            const uiContainer = seekerContainer?.parentElement;
            if (uiContainer && !isWaitingState && uiContainer.style.getPropertyValue('--vibrant-color')) {
                uiContainer.style.removeProperty('--vibrant-color');
            }

            if (seekerContainer) {
                seekerContainer.style.display = (fl.activePipType === 'skin' || hasTrack) ? 'block' : 'none';
            }

            const seeker = fl._els?.seeker;
            if (seeker) {
                const pct = (hasTrack && state.duration > 0) ? Math.min(100, Math.max(0, (state.currentTime / state.duration) * 100)) : 0;
                seeker.style.width = `${pct}%`;
            }

            if (fl.activePipType === 'skin' && fl.pipWin && !fl.pipWin.closed) {
                fl.pipWin.document.body.dataset.flState = isWaitingState ? 'waiting' : (state.paused ? 'paused' : 'playing');
                if (fl._els?.skinTimeCurrent) fl._els.skinTimeCurrent.textContent = fl.formatTime(hasTrack ? state.currentTime : 0);
                if (fl._els?.skinTimeDuration) fl._els.skinTimeDuration.textContent = fl.formatTime(hasTrack ? state.duration : 0);
                const adapter = fl.getActiveAdapter?.();
                const syncToggleBtn = (btn, val) => {
                    if (!btn) return;
                    btn.disabled = val === null || val === undefined;
                    if (val !== null && val !== undefined) btn.setAttribute('aria-pressed', String(!!val));
                };
                syncSkinShuffleBtn(fl._els?.skinShuffleBtn, adapter?.getShuffleState?.());
                syncToggleBtn(fl._els?.skinLikeBtn, adapter?.getLikeState?.());
                syncSkinRepeatBtn(fl._els?.skinRepeatBtn, adapter?.getRepeatState?.());
            }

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
                const adapter = fl.getActiveAdapter?.();
                let isMuted = false;
                if (adapter) {
                    isMuted = adapter.isMuted();
                } else {
                    const media = fl.queryMedia('audio') || fl.queryMedia('video, audio');
                    isMuted = media ? (media.muted || media.volume === 0) : false;
                }
                const targetMuteState = isMuted ? 'muted' : 'unmuted';
                if (muteBtn.dataset.state !== targetMuteState) {
                    muteBtn.dataset.state = targetMuteState;
                    if (fl.setButtonSvg) fl.setButtonSvg(muteBtn, isMuted ? fl.ICON_VOL_MUTE : fl.ICON_VOL_HIGH);
                }
            }
        } else {
            const video = document.getElementById('fl-video-pip-element');
            if (video) {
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

                const adapter = fl.getActiveAdapter?.();
                let isMuted = false;
                if (adapter) {
                    isMuted = adapter.isMuted();
                } else {
                    const media = fl.queryMedia('audio') || fl.queryMedia('video, audio');
                    isMuted = media ? (media.muted || media.volume === 0) : false;
                }

                if (fl.lastHostMutedState === undefined) {
                    fl.lastHostMutedState = isMuted;
                    if (video.muted !== isMuted) {
                        fl.ignoreVideoVolumeEvent = true;
                        video.muted = isMuted;
                    }
                } else if (isMuted !== fl.lastHostMutedState) {
                    fl.lastHostMutedState = isMuted;
                    if (video.muted !== isMuted) {
                        fl.ignoreVideoVolumeEvent = true;
                        video.muted = isMuted;
                    }
                }
            }
        }
    };

})();
