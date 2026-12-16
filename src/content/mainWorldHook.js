(() => {
    if (window.__flMainWorldHookLoaded) return;
    window.__flMainWorldHookLoaded = true;

    const savedHandlers = {};
    let positionStateDisabled = false;
    let originalSetPositionState = null;
    let originalSetActionHandler = null;
    let lastPositionState = null;

    if (window.navigator && window.navigator.mediaSession) {
        // Intercept setActionHandler
        originalSetActionHandler = window.navigator.mediaSession.setActionHandler;
        window.navigator.mediaSession.setActionHandler = function (action, handler) {
            savedHandlers[action] = handler;

            // If we are currently overriding to hide controls in Video PiP
            if (window.__flVideoPipActive && (action === 'seekbackward' || action === 'seekforward' || action === 'seekto')) {
                return;
            }
            return originalSetActionHandler.call(window.navigator.mediaSession, action, handler);
        };

        // Intercept setPositionState
        originalSetPositionState = window.navigator.mediaSession.setPositionState;
        window.navigator.mediaSession.setPositionState = function (state) {
            lastPositionState = state;
            if (positionStateDisabled) {
                return;
            }
            return originalSetPositionState.call(window.navigator.mediaSession, state);
        };
    }

    const PLAY_PAUSE_SELECTORS = [
        '[data-testid="control-button-playpause"]',
        '.play-pause-button',
        '.ytmusicPlayerControlsPlayPauseButton button',
        'ytmusic-player-bar #play-pause-button button',
        'ytmusic-player-bar #play-pause-button',
        'ytmusic-player-bar [class*="play-pause" i] button',
        'ytmusic-player-bar button[aria-keyshortcuts*="k" i]'
    ];
    const PREV_SELECTORS = [
        '.previous-button',
        '.ytmusicPlayerControlsPreviousButton button',
        'ytmusic-player-bar .previous-button button',
        'ytmusic-player-bar [class*="previous" i] button',
        'ytmusic-player-bar [icon*="skip_previous" i]',
        'ytmusic-player-bar button[aria-keyshortcuts*="Shift+P" i]'
    ];
    const NEXT_SELECTORS = [
        '.next-button',
        '.ytmusicPlayerControlsNextButton button',
        'ytmusic-player-bar .next-button button',
        'ytmusic-player-bar [class*="next" i] button',
        'ytmusic-player-bar [icon*="skip_next" i]',
        'ytmusic-player-bar button[aria-keyshortcuts*="Shift+N" i]'
    ];
    const VALID_MEDIA_ACTIONS = new Set(['playpause', 'prev', 'next']);

    const getActiveMedia = (requireLoaded = false) => {
        const medias = Array.from(document.querySelectorAll('video, audio'))
            .filter((el) => el.id !== 'fl-video-pip-element');
        const loaded = medias.find((m) => m.readyState >= 1 && m.duration > 0 && !isNaN(m.duration));
        if (loaded) return loaded;
        return requireLoaded ? null : (medias[0] || null);
    };

    const isTrackLoaded = () => Boolean(getActiveMedia(true));

    const tryMediaSessionAction = (action) => {
        let key = action;
        if (action === 'playpause') {
            const media = getActiveMedia();
            if (!media) return false;
            key = media.paused ? 'play' : 'pause';
        } else if (action === 'prev') {
            key = 'previoustrack';
        } else if (action === 'next') {
            key = 'nexttrack';
        }
        if (typeof savedHandlers[key] !== 'function') return false;
        try {
            savedHandlers[key]();
            return true;
        } catch (e) {
            return false;
        }
    };

    const tryYtmPlayerApi = (action) => {
        const api = document.querySelector('ytmusic-player-bar')?.playerApi_
            || document.getElementById('movie_player');
        if (!api) return false;
        try {
            if (action === 'prev' && typeof api.previousVideo === 'function') {
                api.previousVideo();
                return true;
            }
            if (action === 'next' && typeof api.nextVideo === 'function') {
                api.nextVideo();
                return true;
            }
            return tryYtmPlayPauseApi(api, action);
        } catch (e) {
            return false;
        }
    };

    const tryYtmPlayPauseApi = (api, action) => {
        let target = action;
        if (action === 'playpause') {
            const playerState = typeof api.getPlayerState === 'function' ? api.getPlayerState() : null;
            const media = getActiveMedia();
            const isPlaying = playerState !== null ? playerState === 1 : (media ? !media.paused : false);
            target = isPlaying ? 'pause' : 'play';
        }
        if (target === 'play' && typeof api.playVideo === 'function') {
            api.playVideo();
            return true;
        }
        if (target === 'pause' && typeof api.pauseVideo === 'function') {
            api.pauseVideo();
            return true;
        }
        return false;
    };

    const queryFirstSelector = (selectors) => {
        for (const sel of selectors) {
            const el = document.querySelector(sel);
            if (el) return el;
        }
        return null;
    };

    const findSiblingControl = (isPrev) => {
        const bar = document.querySelector('ytmusic-player-bar');
        const playBtn = queryFirstSelector(PLAY_PAUSE_SELECTORS);
        if (!bar || !playBtn || !bar.contains(playBtn)) return null;

        let cur = playBtn;
        for (let depth = 0; depth < 2 && cur && cur.tagName !== 'YTMUSIC-PLAYER-BAR'; depth++) {
            const sib = isPrev ? cur.previousElementSibling : cur.nextElementSibling;
            if (sib) {
                if (sib.matches('button, [role="button"]')) return sib;
                const nested = sib.querySelector('button, [role="button"]');
                if (nested) return nested;
            }
            cur = cur.parentElement;
        }
        return null;
    };

    const findControlButton = (action) => {
        if (action === 'playpause' || action === 'play' || action === 'pause') {
            return queryFirstSelector(PLAY_PAUSE_SELECTORS);
        }
        if (action === 'prev') {
            return queryFirstSelector(PREV_SELECTORS) || findSiblingControl(true);
        }
        if (action === 'next') {
            return queryFirstSelector(NEXT_SELECTORS) || findSiblingControl(false);
        }
        return null;
    };

    const tryDomControl = (action) => {
        const btn = findControlButton(action);
        if (!btn) return false;
        btn.click();
        return true;
    };

    const tryDirectMediaFallback = (action) => {
        if (action !== 'playpause' && action !== 'play' && action !== 'pause') return false;
        const media = getActiveMedia(true);
        if (!media) return false;
        try {
            const shouldPlay = action === 'play' || (action === 'playpause' && media.paused);
            if (shouldPlay) media.play().catch(() => {});
            else media.pause();
            return true;
        } catch (e) {
            return false;
        }
    };

    const executeMediaAction = (action) => {
        if (tryMediaSessionAction(action)) return true;
        if (tryYtmPlayerApi(action)) return true;
        if (tryDomControl(action)) return true;
        return tryDirectMediaFallback(action);
    };

    const registerDummyPipHandlers = () => {
        const dummyPlayHandler = () => {
            if (savedHandlers.play || isTrackLoaded()) executeMediaAction('play');
        };
        const dummyPauseHandler = () => {
            if (savedHandlers.pause || isTrackLoaded()) executeMediaAction('pause');
        };
        const dummyPrevHandler = () => {
            if (savedHandlers.previoustrack || isTrackLoaded()) executeMediaAction('prev');
        };
        const dummyNextHandler = () => {
            if (savedHandlers.nexttrack || isTrackLoaded()) executeMediaAction('next');
        };

        const map = {
            play: dummyPlayHandler,
            pause: dummyPauseHandler,
            previoustrack: dummyPrevHandler,
            nexttrack: dummyNextHandler
        };
        Object.entries(map).forEach(([action, handler]) => {
            if (!savedHandlers[action]) {
                originalSetActionHandler.call(window.navigator.mediaSession, action, handler);
            }
        });
    };

    const handleVideoPipStart = () => {
        window.__flVideoPipActive = true;
        positionStateDisabled = true;
        if (!window.navigator?.mediaSession || !originalSetActionHandler) return;

        try {
            originalSetPositionState?.call(window.navigator.mediaSession, null);
        } catch (e) {}

        try {
            originalSetActionHandler.call(window.navigator.mediaSession, 'seekbackward', null);
            originalSetActionHandler.call(window.navigator.mediaSession, 'seekforward', null);
            originalSetActionHandler.call(window.navigator.mediaSession, 'seekto', null);
        } catch (e) {}

        try {
            registerDummyPipHandlers();
        } catch (e) {}
    };

    const handleVideoPipStop = () => {
        window.__flVideoPipActive = false;
        positionStateDisabled = false;
        if (!window.navigator?.mediaSession || !originalSetActionHandler) return;

        try {
            if (lastPositionState) {
                originalSetPositionState?.call(window.navigator.mediaSession, lastPositionState);
            }
        } catch (e) {}

        const restored = ['seekbackward', 'seekforward', 'seekto', 'play', 'pause', 'previoustrack', 'nexttrack'];
        try {
            restored.forEach((action) => {
                originalSetActionHandler.call(window.navigator.mediaSession, action, savedHandlers[action] || null);
            });
        } catch (e) {}
    };

    // Skin Mode Audio Visualization Tap
    const mediaAudioNodes = new WeakMap();
    const LOG_BIN_RANGES = [
        [1, 2], [2, 4], [4, 7], [7, 12],
        [12, 20], [20, 34], [34, 58], [58, 96]
    ];
    let visActive = false;
    let visTimer = null;
    let visSilentStreak = 0;
    let visLastBeatEnergy = 0;
    let visPausedSent = false;
    let visRollingPeak = 0.45;

    const ensureMediaAnalyser = (media) => {
        let entry = mediaAudioNodes.get(media);
        if (!entry) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            try {
                const ctx = new AudioCtx();
                const source = ctx.createMediaElementSource(media);
                const analyser = ctx.createAnalyser();
                analyser.fftSize = 256;
                analyser.smoothingTimeConstant = 0.55;
                analyser.minDecibels = -82;
                analyser.maxDecibels = -22;
                source.connect(analyser);
                analyser.connect(ctx.destination);
                entry = { ctx, analyser, bins: new Uint8Array(analyser.frequencyBinCount) };
                mediaAudioNodes.set(media, entry);
            } catch (e) {
                return null;
            }
        }
        if (entry.ctx.state === 'suspended') {
            entry.ctx.resume().catch(() => {});
        }
        return entry;
    };

    const computeVisMetrics = (bins) => {
        const rawBars = LOG_BIN_RANGES.map(([start, end]) => {
            const limit = Math.min(end, bins.length);
            if (limit <= start) return 0;
            let sum = 0;
            for (let i = start; i < limit; i++) sum += bins[i];
            return sum / ((limit - start) * 255);
        });
        const maxBar = Math.max(...rawBars);
        visRollingPeak = Math.max(0.35, maxBar, visRollingPeak * 0.992);
        const bars = rawBars.map((val) => Math.pow(Math.min(1, Math.max(0, val / visRollingPeak)), 1.35));
        const bass = (bars[0] + bars[1]) * 0.5;
        const mid = (bars[2] + bars[3] + bars[4]) / 3;
        const high = (bars[5] + bars[6] + bars[7]) / 3;
        const energy = bass * 0.45 + mid * 0.35 + high * 0.2;
        const delta = energy - visLastBeatEnergy;
        visLastBeatEnergy = visLastBeatEnergy * 0.85 + energy * 0.15;
        const beat = Math.min(1, Math.max(0, delta * 3.5));
        return { bars, bass, mid, high, energy, beat };
    };

    const stopVisSampling = () => {
        visActive = false;
        if (visTimer) {
            window.clearInterval(visTimer);
            visTimer = null;
        }
    };

    const sampleVisFrame = () => {
        if (!visActive) { stopVisSampling(); return; }
        const media = getActiveMedia(true);
        if (!media || media.paused) {
            if (!visPausedSent) {
                visPausedSent = true;
                window.postMessage({ type: 'FL_VIS_FRAME', source: 'paused' }, '*');
            }
            return;
        }
        visPausedSent = false;
        const entry = ensureMediaAnalyser(media);
        if (!entry) {
            window.postMessage({ type: 'FL_VIS_FRAME', source: 'silent' }, '*');
            stopVisSampling();
            return;
        }
        entry.analyser.getByteFrequencyData(entry.bins);
        const hasSignal = entry.bins.some((v) => v > 0);
        if (!hasSignal && !media.muted && media.volume > 0) {
            visSilentStreak += 1;
            if (visSilentStreak >= 15) {
                window.postMessage({ type: 'FL_VIS_FRAME', source: 'silent' }, '*');
                stopVisSampling();
            }
            return;
        }
        visSilentStreak = 0;
        const metrics = computeVisMetrics(entry.bins);
        window.postMessage({ type: 'FL_VIS_FRAME', source: 'live', ...metrics }, '*');
    };

    const startVisSampling = () => {
        visActive = true;
        visSilentStreak = 0;
        visPausedSent = false;
        if (visTimer) return;
        visTimer = window.setInterval(sampleVisFrame, 33);
    };

    // Listen to messages from content script (isolated world)
    window.addEventListener('message', (event) => {
        if (!event.data) return;

        if (event.data.type === 'FL_VIS_CONTROL') {
            if (event.source !== window) return;
            if (event.data.action === 'start') startVisSampling();
            else if (event.data.action === 'stop') stopVisSampling();
            return;
        }

        if (event.data.type === 'FL_MEDIA_ACTION') {
            if (event.source !== window) return;
            const { action } = event.data;
            if (!VALID_MEDIA_ACTIONS.has(action)) return;
            if (action === 'playpause' && !isTrackLoaded()) return;
            executeMediaAction(action);
            return;
        }

        if (event.data.type === 'FL_VIDEO_PIP_START') {
            handleVideoPipStart();
        } else if (event.data.type === 'FL_VIDEO_PIP_STOP') {
            handleVideoPipStop();
        }
    });
})();
