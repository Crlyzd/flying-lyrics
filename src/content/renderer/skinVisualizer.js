(() => {
    const fl = window.FLYING_LYRICS;

    // ─────────────────────────────────────────────────────────────────────────────
    //  FLYING LYRICS — SKIN MODE AUDIO VISUALIZER COORDINATOR
    // ─────────────────────────────────────────────────────────────────────────────

    const EQ_VARS = [
        '--fl-eq-1', '--fl-eq-2', '--fl-eq-3', '--fl-eq-4',
        '--fl-eq-5', '--fl-eq-6', '--fl-eq-7', '--fl-eq-8'
    ];
    const METRIC_KEYS = ['energy', 'bass', 'mid', 'high', 'beat'];
    const METRIC_VARS = [
        '--fl-vis-energy', '--fl-vis-bass', '--fl-vis-mid', '--fl-vis-high', '--fl-vis-beat'
    ];
    const DELTA_THRESHOLD = 0.015;
    const LIVE_TIMEOUT_MS = 600;
    const TICK_MS = 33;

    let isRunning = false;
    let tickTimer = null;
    let listenerAttached = false;
    let visSource = 'none'; // 'none' | 'live' | 'silent'
    let lastLiveFrameMs = 0;
    let playingStartMs = 0;
    let lastLineIdx = -1;
    let lineImpulse = 0;

    let targetBars = new Array(8).fill(0);
    let targetMetrics = [0, 0, 0, 0, 0];
    let smoothBars = new Array(8).fill(0);
    let smoothMetrics = [0, 0, 0, 0, 0];
    let writtenBars = new Array(8).fill(0);
    let writtenMetrics = [0, 0, 0, 0, 0];
    let isResetState = true;

    const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
    const lerp = (a, b, t) => a + (b - a) * t;

    function setVisDataset(mode) {
        const body = fl.pipWin?.document?.body;
        if (!body) return;
        if (mode === 'off') {
            if (body.dataset.flVisualizer !== undefined) delete body.dataset.flVisualizer;
            if (body.dataset.flVis !== 'off') body.dataset.flVis = 'off';
            return;
        }
        if (body.dataset.flVisualizer !== 'true') body.dataset.flVisualizer = 'true';
        if (body.dataset.flVis !== mode) body.dataset.flVis = mode;
    }

    function resetVisualizerVars() {
        setVisDataset('off');
        if (isResetState) return;
        const style = fl.pipWin?.document?.documentElement?.style;
        if (style) {
            for (let i = 0; i < 8; i++) {
                if (writtenBars[i] !== 0) style.setProperty(EQ_VARS[i], '0');
            }
            for (let i = 0; i < METRIC_VARS.length; i++) {
                if (writtenMetrics[i] !== 0) style.setProperty(METRIC_VARS[i], '0');
            }
        }
        smoothBars.fill(0);
        smoothMetrics.fill(0);
        writtenBars.fill(0);
        writtenMetrics.fill(0);
        targetBars.fill(0);
        targetMetrics.fill(0);
        lineImpulse = 0;
        isResetState = true;
    }

    function applySmoothedVars(nextBars, nextMetrics) {
        const style = fl.pipWin?.document?.documentElement?.style;
        if (!style) return;
        isResetState = false;
        for (let i = 0; i < 8; i++) {
            const factor = nextBars[i] > smoothBars[i] ? 0.72 : 0.28;
            smoothBars[i] = lerp(smoothBars[i], nextBars[i], factor);
            if (Math.abs(smoothBars[i] - writtenBars[i]) > DELTA_THRESHOLD) {
                writtenBars[i] = smoothBars[i];
                style.setProperty(EQ_VARS[i], smoothBars[i].toFixed(3));
            }
        }
        for (let i = 0; i < METRIC_VARS.length; i++) {
            const factor = i === 4
                ? (nextMetrics[i] > smoothMetrics[i] ? 0.85 : 0.32)
                : (nextMetrics[i] > smoothMetrics[i] ? 0.72 : 0.28);
            smoothMetrics[i] = lerp(smoothMetrics[i], nextMetrics[i], factor);
            if (Math.abs(smoothMetrics[i] - writtenMetrics[i]) > DELTA_THRESHOLD) {
                writtenMetrics[i] = smoothMetrics[i];
                style.setProperty(METRIC_VARS[i], smoothMetrics[i].toFixed(3));
            }
        }
    }

    function computeSyntheticFrame(currentTime) {
        const activeIdx = fl.lastSkinActiveIdx ?? -1;
        if (activeIdx !== lastLineIdx) {
            lastLineIdx = activeIdx;
            lineImpulse = 1;
        }
        lineImpulse *= 0.86;
        const t = currentTime || 0;
        const kick = Math.pow(Math.max(0, Math.sin(t * 6.4)), 4);
        const snare = Math.pow(Math.max(0, Math.sin(t * 6.4 + Math.PI * 0.5)), 5);
        const bars = new Array(8);
        for (let i = 0; i < 8; i++) {
            const osc = Math.pow(0.5 + 0.5 * Math.sin(t * (3.7 + i * 0.95) + i * 1.45), 2.4);
            const kickBias = i < 3 ? kick * 0.65 : kick * 0.2;
            const snareBias = i >= 4 ? snare * 0.55 : snare * 0.15;
            const raw = clamp01(kickBias + snareBias + osc * 0.62 + lineImpulse * (0.55 - i * 0.04));
            bars[i] = Math.pow(raw, 1.15);
        }
        const bass = (bars[0] + bars[1]) * 0.5;
        const mid = (bars[2] + bars[3] + bars[4]) / 3;
        const high = (bars[5] + bars[6] + bars[7]) / 3;
        const energy = clamp01(bass * 0.45 + mid * 0.35 + high * 0.2);
        const beat = clamp01(Math.max(kick * 0.9, lineImpulse * 0.95));
        return { bars, metrics: [energy, bass, mid, high, beat] };
    }

    function onVisMessage(event) {
        if (event.source !== window || event.data?.type !== 'FL_VIS_FRAME') return;
        const data = event.data;
        if (data.source === 'silent') {
            visSource = 'silent';
            return;
        }
        if (data.source !== 'live' || !Array.isArray(data.bars)) return;
        visSource = 'live';
        lastLiveFrameMs = performance.now();
        for (let i = 0; i < 8; i++) {
            targetBars[i] = clamp01(Number(data.bars[i]) || 0);
        }
        for (let i = 0; i < METRIC_KEYS.length; i++) {
            targetMetrics[i] = clamp01(Number(data[METRIC_KEYS[i]]) || 0);
        }
    }

    function tickVisualizer() {
        if (!isRunning) return;
        if (!fl.pipWin || fl.pipWin.closed || fl.activePipType !== 'skin' || fl.ecoMode) {
            fl.stopSkinVisualizer();
            return;
        }
        const state = typeof fl.getPlayerState === 'function' ? fl.getPlayerState() : { paused: true, currentTime: 0 };
        const isPlaying = !state.paused && !fl.isWaitingState;
        if (!isPlaying) {
            playingStartMs = 0;
            resetVisualizerVars();
            return;
        }

        const now = performance.now();
        if (!playingStartMs) playingStartMs = now;
        const hasFreshLive = visSource === 'live' && (now - lastLiveFrameMs) < LIVE_TIMEOUT_MS;
        if (hasFreshLive) {
            setVisDataset('live');
            applySmoothedVars(targetBars, targetMetrics);
            return;
        }

        if (visSource === 'silent' || (now - playingStartMs) >= LIVE_TIMEOUT_MS) {
            const synth = computeSyntheticFrame(state.currentTime);
            setVisDataset('synthetic');
            applySmoothedVars(synth.bars, synth.metrics);
        }
    }

    fl.syncSkinVisualizerState = function (isPlaying) {
        if (!isRunning) return;
        if (!isPlaying || fl.ecoMode || fl.activePipType !== 'skin') {
            playingStartMs = 0;
            resetVisualizerVars();
        }
    };

    fl.startSkinVisualizer = function () {
        if (fl.activePipType !== 'skin' || fl.ecoMode || !fl.pipWin || fl.pipWin.closed) {
            fl.stopSkinVisualizer();
            return;
        }
        if (!listenerAttached) {
            window.addEventListener('message', onVisMessage);
            listenerAttached = true;
        }
        visSource = 'none';
        lastLiveFrameMs = 0;
        playingStartMs = 0;
        lastLineIdx = fl.lastSkinActiveIdx ?? -1;
        isRunning = true;
        window.postMessage({ type: 'FL_VIS_CONTROL', action: 'start' }, '*');
        if (!tickTimer) {
            tickTimer = window.setInterval(tickVisualizer, TICK_MS);
        }
    };

    fl.stopSkinVisualizer = function () {
        isRunning = false;
        playingStartMs = 0;
        if (tickTimer) {
            window.clearInterval(tickTimer);
            tickTimer = null;
        }
        if (listenerAttached) {
            window.removeEventListener('message', onVisMessage);
            listenerAttached = false;
        }
        try {
            window.postMessage({ type: 'FL_VIS_CONTROL', action: 'stop' }, '*');
        } catch (e) {}
        resetVisualizerVars();
    };
})();
