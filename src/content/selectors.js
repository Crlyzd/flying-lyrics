(() => {
    const fl = window.FLYING_LYRICS = window.FLYING_LYRICS || {};

    // Helper to query video/audio elements while excluding our virtual Video PiP element
    fl.queryMedia = (selector) => {
        const els = Array.from(document.querySelectorAll(selector || 'video, audio'));
        return els.find(el => el.id !== 'fl-video-pip-element') || null;
    };
    fl.queryMediaAll = (selector) => {
        return Array.from(document.querySelectorAll(selector || 'video, audio'))
            .filter(el => el.id !== 'fl-video-pip-element');
    };

    let cachedMedia = null;
    let lastYtmShuffleCheckMs = 0;
    let lastYtmShuffleComputed = 'off';
    let lastYtmRepeatCheckMs = 0;
    let lastYtmRepeatComputed = 'off';
    const getSpotifyMedia = () => {
        // Query audio elements specifically to avoid canvas/artist loop video elements
        const audioEls = Array.from(document.querySelectorAll('audio'));
        const medias = audioEls.length > 0 ? audioEls : fl.queryMediaAll('video, audio');
        const uiDuration = fl.adapters?.spotify?.getDuration ? fl.adapters.spotify.getDuration() : null;
        if (uiDuration && uiDuration > 1) {
            const match = medias.find(m => m.duration && Math.abs(m.duration - uiDuration) < 2);
            if (match) return match;
        }
        if (cachedMedia && document.body.contains(cachedMedia) && cachedMedia.readyState >= 2 && cachedMedia.duration > 0 && !cachedMedia.ended && cachedMedia.id !== 'fl-video-pip-element') {
            return cachedMedia;
        }
        cachedMedia = medias.find(m => m.readyState >= 2 && m.duration > 0);
        return cachedMedia;
    };

    const findSpotifyShuffleBtn = () => {
        const selectors = [
            '[data-testid="control-button-shuffle"]',
            '[data-testid="player-controls"] [data-testid*="shuffle" i], footer [data-testid*="shuffle" i]',
            '[data-testid="player-controls"] button[aria-label*="shuffle" i], footer button[aria-label*="shuffle" i]'
        ];
        for (const sel of selectors) {
            const el = document.querySelector(sel);
            if (el) return el;
        }
        const skipBack = document.querySelector('[data-testid="control-button-skip-back"]');
        const prev = skipBack?.previousElementSibling;
        return prev?.tagName === 'BUTTON' ? prev : null;
    };

    const findSpotifyLikeBtn = () => {
        const selectors = [
            '[data-testid="now-playing-widget"] [data-testid="add-button"]',
            '[data-testid="control-button-heart"]',
            '[data-testid="add-button"]'
        ];
        for (const sel of selectors) {
            const el = document.querySelector(sel);
            if (el) return el;
        }
        let scope = document.querySelector('[data-testid="cover-art-button"]')?.parentElement;
        for (let i = 0; i < 4 && scope && !scope.querySelector('[data-testid="control-button-playpause"]'); i++) {
            const toggle = scope.querySelector('button[aria-checked], button[aria-pressed]');
            if (toggle) return toggle;
            const iconBtn = Array.from(scope.querySelectorAll('button')).find(b =>
                b.dataset.testid !== 'cover-art-button' && !b.querySelector('img') && b.querySelector('svg')
            );
            if (iconBtn) return iconBtn;
            scope = scope.parentElement;
        }
        return null;
    };

    const findYtmSiblingBtn = (anchorEl, direction) => {
        if (!anchorEl) return null;
        let curr = anchorEl;
        for (let level = 0; level < 2 && curr; level++) {
            let sib = curr[direction];
            while (sib) {
                if (sib.matches('button, [role="button"]')) return sib;
                const inner = sib.querySelector('button, [role="button"]');
                if (inner) return inner;
                sib = sib[direction];
            }
            curr = curr.parentElement;
            if (!curr || curr.tagName === 'YTMUSIC-PLAYER-BAR') break;
        }
        return null;
    };

    const queryYtmRoot = (root, selectors) => {
        for (const sel of selectors) {
            const el = root.querySelector(sel);
            if (el) return el;
        }
        return null;
    };

    const findYtmShuffleBtn = () => {
        const bar = document.querySelector('ytmusic-player-bar');
        const barMatch = bar?.querySelector('.shuffle');
        if (barMatch) return barMatch;
        const newUiMatch = queryYtmRoot(document, [
            '.ytmusicPlayerControlsShuffleButton button',
            '[class*="ytmusicPlayerControlsShuffleButton"] button'
        ]);
        if (newUiMatch) return newUiMatch;
        const root = bar || document;
        const fallback = queryYtmRoot(root, [
            '[class*="shuffle" i] button',
            'button[class*="shuffle" i]',
            '[class*="shuffle" i]',
            '[icon*="shuffle" i]',
            'button[aria-keyshortcuts*="s" i]'
        ]);
        if (fallback) return fallback;
        const prevBtn = root.querySelector('.previous-button, .ytmusicPlayerControlsPreviousButton button, [class*="ytmusicPlayerControlsPreviousButton"] button, [class*="previous" i] button, [icon*="skip_previous" i], button[aria-keyshortcuts*="Shift+P" i]');
        return findYtmSiblingBtn(prevBtn, 'previousElementSibling');
    };

    const findYtmRepeatBtn = () => {
        const bar = document.querySelector('ytmusic-player-bar');
        const barMatch = bar?.querySelector('.repeat');
        if (barMatch) return barMatch;
        const newUiMatch = queryYtmRoot(document, [
            '.ytmusicPlayerControlsRepeatButton button',
            '[class*="ytmusicPlayerControlsRepeatButton"] button'
        ]);
        if (newUiMatch) return newUiMatch;
        const root = bar || document;
        const fallback = queryYtmRoot(root, [
            '[class*="repeat" i] button',
            'button[class*="repeat" i]',
            '[class*="repeat" i]',
            '[icon*="repeat" i]',
            'button[aria-keyshortcuts*="r" i]'
        ]);
        if (fallback) return fallback;
        const nextBtn = root.querySelector('.next-button, .ytmusicPlayerControlsNextButton button, [class*="ytmusicPlayerControlsNextButton"] button, [class*="next" i] button, [icon*="skip_next" i], button[aria-keyshortcuts*="Shift+N" i]');
        return findYtmSiblingBtn(nextBtn, 'nextElementSibling');
    };

    const isYtmBtnDisabled = (btn, inner) => (
        btn.disabled || btn.getAttribute('aria-disabled') === 'true' ||
        inner?.disabled || inner?.getAttribute('aria-disabled') === 'true'
    );

    const isYtmBtnActive = (btn, inner) => (
        btn.classList.contains('active') || btn.hasAttribute('active') ||
        inner?.classList.contains('active') || inner?.hasAttribute('active')
    );

    const getYtmBtnPressed = (btn, inner) => (
        btn.getAttribute('aria-pressed') ?? inner?.getAttribute('aria-pressed') ??
        btn.getAttribute('aria-checked') ?? inner?.getAttribute('aria-checked')
    );

    const findYtmLikeBtn = () => {
        const btn = queryYtmRoot(document, [
            'ytmusic-player-bar ytmusic-like-button-renderer #button-shape-like button',
            'ytmusic-player-bar ytmusic-like-button-renderer tp-yt-paper-icon-button.like',
            'segmented-like-dislike-button-view-model button.ytSpecButtonShapeNextSegmentedStart',
            'segmented-like-dislike-button-view-model button'
        ]);
        return btn && !btn.closest('ytmusic-player-queue-item') ? btn : null;
    };

    const getYtmBtnLabel = (btn, inner) => (
        btn.getAttribute('aria-label') || inner?.getAttribute('aria-label') ||
        btn.getAttribute('title') || inner?.getAttribute('title') || ''
    ).toLowerCase();

    const isYtmBtnBright = (btn) => {
        if (!btn) return false;
        const icon = btn.querySelector('svg, yt-icon, #icon') || btn;
        if (icon !== btn && parseFloat(window.getComputedStyle(btn).opacity || '1') < 0.85) return false;
        const style = window.getComputedStyle(icon);
        if (parseFloat(style.opacity || '1') < 0.85) return false;
        const m = (style.color || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        if (!m) return false;
        const alpha = m[4] !== undefined ? parseFloat(m[4]) : 1;
        return alpha >= 0.85 && +m[1] >= 220 && +m[2] >= 220 && +m[3] >= 220;
    };

    // --- PLATFORM ADAPTERS ---
    fl.adapters = {
        spotify: {
            matches: () => window.location.hostname.includes('spotify.com'),
            getCurrentTime: () => {
                const timeEl = document.querySelector('[data-testid="playback-position"]');
                return timeEl ? (fl.parseTime ? fl.parseTime(timeEl.textContent) : 0) : null;
            },
            getDuration: () => {
                const durationEl = document.querySelector('[data-testid="playback-duration"]');
                return durationEl ? (fl.parseTime ? fl.parseTime(durationEl.textContent) : 1) : null;
            },
            isPaused: () => {
                const media = getSpotifyMedia();
                if (media) return media.paused;

                const playBtn = document.querySelector('[data-testid="control-button-playpause"]');
                if (playBtn) {
                    const svg = playBtn.querySelector('svg');
                    const path = svg ? svg.querySelector('path') : null;
                    if (path) {
                        const d = path.getAttribute('d') || '';
                        // Language-agnostic fallback: Spotify's play/pause SVG paths remain the same across locales.
                        // - Play icon (triangle) is 1 closed path (1 'z' command) -> returns true (is paused)
                        // - Pause icon (two bars) is 2 closed paths (2 'z' commands) -> returns false (is playing)
                        const zCount = (d.match(/z/gi) || []).length;
                        if (zCount > 1) return false;
                        if (zCount === 1) return true;
                    }
                    return playBtn.getAttribute('aria-label') === 'Play';
                }
                return true;
            },
            getCoverArt: () => {
                const spotiImg = document.querySelector('[data-testid="now-playing-widget"] img') ||
                    document.querySelector('img[data-testid="cover-art-image"]');
                return spotiImg ? spotiImg.src : null;
            },
            clickPlayPause: () => {
                document.querySelector('[data-testid="control-button-playpause"]')?.click();
            },
            clickPrev: () => {
                document.querySelector('[data-testid="control-button-skip-back"]')?.click();
            },
            clickNext: () => {
                document.querySelector('[data-testid="control-button-skip-forward"]')?.click();
            },
            toggleMute: () => {
                document.querySelector('[data-testid="volume-bar-toggle-mute-button"]')?.click();
            },
            isMuted: () => {
                const volumeInput = document.querySelector('[data-testid="volume-bar"] input') || 
                                    document.querySelector('input[aria-label="Change volume"]') ||
                                    document.querySelector('[data-testid="volume-bar"] [role="slider"]');
                if (volumeInput) {
                    const val = volumeInput.value || volumeInput.getAttribute('aria-valuenow');
                    if (val !== null && val !== undefined) {
                        return parseFloat(val) === 0;
                    }
                }

                const muteToggleBtn = document.querySelector('[data-testid="volume-bar-toggle-mute-button"]');
                if (muteToggleBtn) {
                    const label = muteToggleBtn.getAttribute('aria-label') || '';
                    if (label.toLowerCase().includes('unmute')) return true;
                    if (label.toLowerCase().includes('mute')) return false;
                }

                const media = getSpotifyMedia();
                if (media && media.tagName === 'AUDIO') return media.muted || media.volume === 0;

                return false;
            },
            seek: (percent) => {
                const spotifyProgressBar = document.querySelector('[data-testid="progress-bar"]');
                if (spotifyProgressBar) {
                    const spRect = spotifyProgressBar.getBoundingClientRect();
                    const targetX = spRect.left + (percent * spRect.width);
                    const targetY = spRect.top + (spRect.height / 2);

                    const pointerDown = new PointerEvent('pointerdown', {
                        bubbles: true, cancelable: true,
                        clientX: targetX, clientY: targetY, pointerId: 1, pointerType: 'mouse'
                    });
                    spotifyProgressBar.dispatchEvent(pointerDown);

                    const pointerUp = new PointerEvent('pointerup', {
                        bubbles: true, cancelable: true,
                        clientX: targetX, clientY: targetY, pointerId: 1, pointerType: 'mouse'
                    });
                    spotifyProgressBar.dispatchEvent(pointerUp);
                }
            },
            getDomMetadata: () => {
                const titleEl = document.querySelector('[data-testid="context-item-info-title"], [data-testid="now-playing-widget"] [data-testid="track-info-title"], [data-testid="now-playing-widget"] a[data-testid="context-item-link"]');
                const artistEls = Array.from(document.querySelectorAll('[data-testid="context-item-info-artist"] a, [data-testid="context-item-info-subtitles"] a, [data-testid="now-playing-widget"] [data-testid="track-info-artist"] a'));
                const artistContainer = document.querySelector('[data-testid="context-item-info-artist"], [data-testid="context-item-info-subtitles"], [data-testid="now-playing-widget"] [data-testid="track-info-artist"]');

                const title = titleEl ? titleEl.textContent.trim() : '';
                let artist = '';
                if (artistEls.length > 0) {
                    artist = artistEls.map(a => a.textContent.trim()).filter(Boolean).join(', ');
                } else if (artistContainer) {
                    artist = artistContainer.textContent.trim();
                }
                const album = navigator.mediaSession?.metadata?.album || '';
                return { title, artist, album };
            },
            clickShuffle: () => {
                findSpotifyShuffleBtn()?.click();
            },
            getShuffleState: () => {
                const btn = findSpotifyShuffleBtn();
                if (!btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return null;
                const checked = btn.getAttribute('aria-checked');
                const pressed = btn.getAttribute('aria-pressed');
                if (checked === 'mixed') return 'smart';
                if (checked === 'true' || pressed === 'true') return 'on';
                if (checked === 'false' || pressed === 'false') return 'off';
                const label = (btn.getAttribute('aria-label') || '').toLowerCase();
                if (label.includes('smart') && (label.includes('disable') || label.includes('turn off'))) return 'smart';
                if (label.includes('disable') || label.includes('turn off')) return 'on';
                return 'off';
            },
            clickRepeat: () => {
                document.querySelector('[data-testid="control-button-repeat"]')?.click();
            },
            getRepeatState: () => {
                const btn = document.querySelector('[data-testid="control-button-repeat"]');
                if (!btn) return null;
                const checked = btn.getAttribute('aria-checked');
                if (checked === 'mixed') return 'one';
                return checked === 'true' ? 'all' : 'off';
            },
            clickLike: () => {
                findSpotifyLikeBtn()?.click();
            },
            getLikeState: () => {
                const btn = findSpotifyLikeBtn();
                if (!btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return null;
                const checked = btn.getAttribute('aria-checked');
                const pressed = btn.getAttribute('aria-pressed');
                if (checked !== null || pressed !== null) {
                    return checked === 'true' || pressed === 'true';
                }
                const label = (btn.getAttribute('aria-label') || '').toLowerCase();
                if (label.includes('remove') || label.includes('saved')) return true;
                if (label.includes('add') || label.includes('save')) return false;
                return false;
            }
        },
        ytmusic: {
            matches: () => window.location.hostname.includes('music.youtube.com'),
            getCurrentTime: () => {
                const pb = document.querySelector('#progress-bar.ytmusic-player-bar');
                return pb ? parseFloat(pb.getAttribute('aria-valuenow')) : null;
            },
            getDuration: () => {
                const pb = document.querySelector('#progress-bar.ytmusic-player-bar');
                return pb ? parseFloat(pb.getAttribute('aria-valuemax')) : null;
            },
            isPaused: () => {
                const vid = fl.queryMedia('video');
                return vid ? vid.paused : true;
            },
            getCoverArt: () => {
                const ytImg = document.querySelector('.ytmusic-player-bar img');
                return ytImg ? ytImg.src : null;
            },
            clickPlayPause: () => {
                const media = fl.queryMedia('video, audio');
                // Guard: only play/pause YTM if a track is loaded with valid duration
                if (media && media.duration && !isNaN(media.duration)) {
                    window.postMessage({ type: 'FL_MEDIA_ACTION', action: 'playpause' }, '*');
                }
            },
            clickPrev: () => {
                window.postMessage({ type: 'FL_MEDIA_ACTION', action: 'prev' }, '*');
            },
            clickNext: () => {
                window.postMessage({ type: 'FL_MEDIA_ACTION', action: 'next' }, '*');
            },
            toggleMute: () => {
                const media = fl.queryMedia('video, audio');
                if (media) media.muted = !media.muted;
            },
            isMuted: () => {
                const media = fl.queryMedia('audio') || fl.queryMedia('video, audio');
                return media ? (media.muted || media.volume === 0) : false;
            },
            seek: (percent) => {
                const video = fl.queryMedia('video');
                if (video && video.duration) {
                    video.currentTime = percent * video.duration;
                }
            },
            getDomMetadata: () => {
                const titleEl = document.querySelector('ytmusic-player-bar .title, .ytmusic-player-bar.title, yt-formatted-string.title.ytmusic-player-bar');
                const artistEls = Array.from(document.querySelectorAll('ytmusic-player-bar .subtitle a, ytmusic-player-bar .byline a, .ytmusic-player-bar.subtitle a'));
                const subtitleEl = document.querySelector('ytmusic-player-bar .subtitle, ytmusic-player-bar .byline, .ytmusic-player-bar.subtitle');

                const title = titleEl ? titleEl.textContent.trim() : '';
                let artist = '';
                if (artistEls.length > 0) {
                    artist = artistEls.map(a => a.textContent.trim()).filter(Boolean).join(', ');
                } else if (subtitleEl) {
                    artist = subtitleEl.textContent.split('•')[0].trim();
                }
                let album = navigator.mediaSession?.metadata?.album || '';
                if (!album && subtitleEl) {
                    const parts = subtitleEl.textContent.split('•').map(s => s.trim()).filter(Boolean);
                    if (parts.length >= 2) album = parts[1];
                }
                return { title, artist, album };
            },
            clickShuffle: () => {
                lastYtmShuffleCheckMs = 0;
                const btn = findYtmShuffleBtn();
                (btn?.querySelector('button') || btn)?.click();
            },
            getShuffleState: () => {
                const bar = document.querySelector('ytmusic-player-bar');
                const barAttr = bar?.getAttribute('shuffle-on_') ?? bar?.getAttribute('shuffle-on');
                if (barAttr !== null && barAttr !== undefined) return barAttr !== 'false' ? 'on' : 'off';
                const barMode = (bar?.getAttribute('shuffle-mode_') || bar?.getAttribute('shuffle-mode') || '').toUpperCase();
                if (barMode === 'ON' || barMode === 'SHUFFLE') return 'on';
                if (barMode === 'OFF' || barMode === 'NONE') return 'off';

                const btn = findYtmShuffleBtn();
                if (!btn) return null;
                const inner = btn.querySelector('button, [aria-pressed], [aria-checked], [aria-label]');
                if (isYtmBtnDisabled(btn, inner)) return null;

                const pressed = getYtmBtnPressed(btn, inner);
                if (pressed === 'true') return 'on';
                if (pressed === 'false') return 'off';
                if (isYtmBtnActive(btn, inner)) return 'on';

                const label = getYtmBtnLabel(btn, inner);
                if (label.includes('turn off') || label.includes('disable')) return 'on';
                if (label.includes('turn on') || label.includes('enable')) return 'off';

                const dur = fl.adapters.ytmusic.getDuration();
                if (!dur || isNaN(dur) || dur <= 0) return 'off';

                const now = performance.now();
                if (now - lastYtmShuffleCheckMs < 1500) return lastYtmShuffleComputed;
                lastYtmShuffleCheckMs = now;
                lastYtmShuffleComputed = isYtmBtnBright(btn) ? 'on' : 'off';
                return lastYtmShuffleComputed;
            },
            clickRepeat: () => {
                lastYtmRepeatCheckMs = 0;
                const btn = findYtmRepeatBtn();
                (btn?.querySelector('button') || btn)?.click();
            },
            getRepeatState: () => {
                const bar = document.querySelector('ytmusic-player-bar');
                const mode = (bar?.getAttribute('repeat-mode_') || bar?.getAttribute('repeat-mode') || '').toUpperCase();
                if (mode === 'ONE') return 'one';
                if (mode === 'ALL') return 'all';
                if (mode === 'NONE' || mode === 'OFF') return 'off';

                const btn = findYtmRepeatBtn();
                if (!btn) return null;
                const inner = btn.querySelector('button, [aria-pressed], [aria-checked], [aria-label]');
                if (isYtmBtnDisabled(btn, inner)) return null;

                const iconAttr = (btn.getAttribute('icon') || btn.querySelector('[icon]')?.getAttribute('icon') || '').toLowerCase();
                if (iconAttr.includes('repeat_one')) return 'one';

                const label = getYtmBtnLabel(btn, inner);
                const pressed = getYtmBtnPressed(btn, inner);
                if (pressed === 'mixed') return 'one';
                if (pressed === 'true') return (label.includes('one') || label.includes('satu') || /\b1\b/.test(label)) ? 'one' : 'all';
                if (pressed === 'false') return 'off';
                if (isYtmBtnActive(btn, inner)) return 'all';

                if (label.includes('one') || label.includes('satu') || /\b1\b/.test(label)) return 'one';
                if (label.includes('all')) return 'all';
                if (label.includes('off')) return 'off';

                const dur = fl.adapters.ytmusic.getDuration();
                if (!dur || isNaN(dur) || dur <= 0) return 'off';
                const now = performance.now();
                if (now - lastYtmRepeatCheckMs < 1500) return lastYtmRepeatComputed;
                lastYtmRepeatCheckMs = now;
                lastYtmRepeatComputed = isYtmBtnBright(btn) ? 'all' : 'off';
                return lastYtmRepeatComputed;
            },
            clickLike: () => findYtmLikeBtn()?.click(),
            getLikeState: () => {
                const likeRenderer = document.querySelector('ytmusic-player-bar ytmusic-like-button-renderer');
                const status = likeRenderer?.getAttribute('like-status');
                if (status) return status === 'LIKE';
                const btn = findYtmLikeBtn();
                if (!btn || isYtmBtnDisabled(btn, null)) return null;
                const pressed = getYtmBtnPressed(btn, null);
                return pressed === 'true' ? true : (pressed === 'false' ? false : null);
            }
        }
    };

    // Helper to get active platform adapter or null
    fl.getActiveAdapter = () => {
        if (fl.adapters.spotify.matches()) return fl.adapters.spotify;
        if (fl.adapters.ytmusic.matches()) return fl.adapters.ytmusic;
        return null;
    };

})();
