(() => {
    const fl = window.FLYING_LYRICS;

    // ─────────────────────────────────────────────────────────────────────────────
    //  FLYING LYRICS — FLOATING LAUNCHER & AUTO-LAUNCH LISTENER (content UI context)
    // ─────────────────────────────────────────────────────────────────────────────

    // Keep exact 5-layer RGBA signature ([outset, outset, outset, outset, inset]) so CSS interpolates smoothly
    const LAUNCHER_BASE_SHADOW = [
        '0 2px 8px rgba(0, 0, 0, 0.38)',
        '0 2px 8px rgba(168, 85, 247, 0)',
        '-4px 2px 10px rgba(6, 182, 212, 0)',
        '4px 2px 10px rgba(236, 72, 153, 0)',
        'inset 0 1px 0 rgba(255, 255, 255, 0.25)'
    ].join(', ');

    const LAUNCHER_HOVER_SHADOW = [
        '0 4px 12px rgba(0, 0, 0, 0.42)',
        '0 3px 12px rgba(168, 85, 247, 0.24)',
        '-4px 2px 10px rgba(6, 182, 212, 0.16)',
        '4px 2px 10px rgba(236, 72, 153, 0.16)',
        'inset 0 1px 0 rgba(255, 255, 255, 0.34)'
    ].join(', ');

    const LAUNCHER_PULSE_SHADOW = [
        '0 4px 14px rgba(0, 0, 0, 0.42)',
        '0 0 16px rgba(168, 85, 247, 0.42)',
        '-4px 2px 14px rgba(6, 182, 212, 0.55)',
        '4px 2px 14px rgba(236, 72, 153, 0.42)',
        'inset 0 1px 0 rgba(255, 255, 255, 0.35)'
    ].join(', ');

    const LAUNCHER_TRANSITION = 'transform 0.18s ease, filter 0.35s ease, box-shadow 0.45s cubic-bezier(0.22, 1, 0.36, 1)';

    function bindLauncherEvents(btn) {
        btn.onmouseover = () => {
            btn.style.filter = 'brightness(0.95) saturate(1.06)';
            btn.style.boxShadow = LAUNCHER_HOVER_SHADOW;
        };
        btn.onmouseout = () => {
            btn.style.filter = '';
            btn.style.boxShadow = LAUNCHER_BASE_SHADOW;
            btn.style.transform = 'scale(1)';
        };
        btn.onmousedown = () => {
            btn.style.transform = 'scale(0.98)';
        };
        btn.onmouseup = () => {
            btn.style.transform = 'scale(1)';
        };
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            await fl.launchPip();
        });
    }

    function mountLauncherButton(btn, isSpotify, isYTM) {
        if (isSpotify) {
            Object.assign(btn.style, {
                marginRight: '8px',
                marginBottom: '33px',
                height: '20px'
            });

            const rightControls = document.querySelector('.main-nowPlayingBar-right') ||
                document.querySelector('[data-testid="now-playing-widget"]') ||
                document.querySelector('.volume-bar')?.parentElement;

            if (rightControls) {
                rightControls.insertBefore(btn, rightControls.firstChild);
            } else {
                Object.assign(btn.style, { position: 'fixed', bottom: '46px', right: '20px' });
                document.body.appendChild(btn);
            }
            return;
        }

        if (isYTM) {
            Object.assign(btn.style, { position: 'fixed', top: '80px', right: '20px' });
            document.body.appendChild(btn);
        }
    }

    fl.createLauncher = function () {
        const host = window.location.hostname;
        const isSpotify = host.includes('spotify');
        const isYTM = host.includes('music.youtube');

        if (!isSpotify && !isYTM) return;
        if (document.getElementById('pip-trigger')) return;

        const btn = document.createElement('button');
        btn.id = 'pip-trigger';
        btn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px; flex-shrink: 0;">
            <path d="M9 18V5l12-2v13"></path>
            <circle cx="6" cy="18" r="3"></circle>
            <circle cx="18" cy="16" r="3"></circle>
        </svg>
        <span style="white-space: nowrap;">FLYING LYRICS</span>
    `;

        Object.assign(btn.style, {
            zIndex: 99999,
            padding: '3px 8px',
            background: 'linear-gradient(135deg, #22d3ee 0%, #f472b6 100%)',
            color: '#fff',
            border: 'none',
            borderRadius: '50px',
            cursor: 'pointer',
            fontWeight: 'bold',
            boxShadow: LAUNCHER_BASE_SHADOW,
            textShadow: '0 1px 2px rgba(0, 0, 0, 0.14)',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '9px',
            transition: LAUNCHER_TRANSITION
        });

        bindLauncherEvents(btn);
        mountLauncherButton(btn, isSpotify, isYTM);

        if (fl.pipMode === 'video' && typeof fl.prepareVideoPip === 'function') {
            fl.prepareVideoPip();
        }
    };

    // Visual handoff helper when mode is switched (especially for Firefox)
    fl.pulseLauncherButton = function (newMode) {
        const btn = document.getElementById('pip-trigger');
        if (!btn) return;

        btn._cancelPulse?.();

        const modeLabels = { video: 'Borderless Mode', skin: 'Skin Mode', document: 'Standard Mode' };
        const modeLabel = modeLabels[newMode] || 'Standard Mode';
        btn.title = `Mode switched to ${modeLabel}! Click to launch.`;

        btn.style.transition = 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
        btn.style.boxShadow = LAUNCHER_PULSE_SHADOW;
        btn.style.transform = 'scale(1.08)';

        let count = 0;
        const cleanup = () => {
            clearInterval(pulseInterval);
            btn.removeEventListener('click', cleanup);
            if (btn._cancelPulse === cleanup) btn._cancelPulse = null;
            btn.style.transition = LAUNCHER_TRANSITION;
            btn.style.boxShadow = LAUNCHER_BASE_SHADOW;
            btn.style.transform = 'scale(1)';
        };

        const pulseInterval = setInterval(() => {
            count++;
            if (count >= 8 || !document.getElementById('pip-trigger')) {
                cleanup();
                return;
            }
            btn.style.transform = count % 2 === 0 ? 'scale(1.08)' : 'scale(1)';
            btn.style.boxShadow = count % 2 === 0 ? LAUNCHER_PULSE_SHADOW : LAUNCHER_BASE_SHADOW;
        }, 500);

        btn._cancelPulse = cleanup;
        btn.addEventListener('click', cleanup);
    };

    // Global auto-launch click listener (First-interaction trigger across Chrome and Firefox)
    window.addEventListener('click', (e) => {
        if (fl.autoLaunch && !fl.hasAutoLaunched && (!fl.pipWin || fl.pipWin.closed)) {
            const btn = document.getElementById('pip-trigger');
            if (btn && btn.contains(e.target)) return;

            if (typeof fl.launchPip === 'function') {
                fl.launchPip().catch(err => {
                    console.warn("[Flying Lyrics] Auto-launch prevented by browser activation policy:", err);
                });
            }
        }
    }, { capture: true });

})();

