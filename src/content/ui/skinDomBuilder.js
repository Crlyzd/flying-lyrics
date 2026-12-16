(() => {
    const fl = window.FLYING_LYRICS;

    const ICON_PREV = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 20L9 12l10-8v16zM5 19V5"/></svg>`;
    const ICON_NEXT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4l10 8-10 8V4zM19 5v14"/></svg>`;
    const ICON_CC = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" ry="2"></rect><path d="M10 9.5a2 2 0 0 0 -2 2v1a2 2 0 0 0 2 2"></path><path d="M16 9.5a2 2 0 0 0 -2 2v1a2 2 0 0 0 2 2"></path></svg>`;
    const ICON_SHUFFLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line></svg>`;
    const ICON_SHUFFLE_SMART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line><path d="M5 10l.8-2.2L8 7l-2.2-.8L5 4l-.8 2.2L2 7l2.2.8z" fill="currentColor" stroke="none"></path></svg>`;
    fl.ICON_SHUFFLE = ICON_SHUFFLE;
    fl.ICON_SHUFFLE_SMART = ICON_SHUFFLE_SMART;
    const ICON_REPEAT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>`;
    const ICON_REPEAT_ONE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path><path d="M11 10.5L12.5 9.5V15M11 15h3"></path></svg>`;
    fl.ICON_REPEAT = ICON_REPEAT;
    fl.ICON_REPEAT_ONE = ICON_REPEAT_ONE;
    const ICON_HEART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`;

    function makeEl(doc, tag, className, id) {
        const node = doc.createElement(tag);
        if (className) node.className = className;
        if (id) node.id = id;
        return node;
    }

    function makeIconBtn(doc, id, className, title, svgStr) {
        const btn = makeEl(doc, 'button', `btn fl-btn ${className}`, id);
        btn.type = 'button';
        btn.title = title;
        if (svgStr && fl.setButtonSvg) fl.setButtonSvg(btn, svgStr);
        return btn;
    }

    function buildHeader(doc) {
        const header = makeEl(doc, 'header', 'fl-header');
        const brand = makeEl(doc, 'div', 'fl-brand');
        brand.textContent = 'FLYING LYRICS';

        const right = makeEl(doc, 'div', 'fl-header-right');
        const sync = makeEl(doc, 'div', 'fl-sync-badge', 'sync-indicator');
        const dot = makeEl(doc, 'div', 'sync-dot');
        const spinner = makeEl(doc, 'div', 'sync-spinner');
        const syncText = makeEl(doc, 'span', '', 'sync-text');
        syncText.textContent = 'UNSYNCED';
        sync.append(dot, spinner, syncText);

        const backBtn = makeEl(doc, 'button', 'fl-back-btn', 'back-btn');
        backBtn.type = 'button';
        backBtn.textContent = '⤺';
        backBtn.title = 'Back to tab';
        right.append(sync, backBtn);

        header.append(brand, right);
        return { header, backBtn };
    }

    function markCoverEmpty(img) {
        if (!img) return;
        img.removeAttribute('src');
        img.classList.add('is-empty');
    }

    function buildTrackCard(doc) {
        const card = makeEl(doc, 'section', 'fl-track-card');
        const art = makeEl(doc, 'img', 'fl-cover-art is-empty', 'skin-cover-art');
        art.alt = '';
        art.addEventListener('error', () => markCoverEmpty(art));
        art.addEventListener('load', () => {
            if (art.naturalWidth <= 1 && art.naturalHeight <= 1) {
                markCoverEmpty(art);
            } else {
                art.classList.remove('is-empty');
            }
        });

        const meta = makeEl(doc, 'div', 'fl-track-meta');
        const title = makeEl(doc, 'div', 'fl-track-title', 'skin-track-title');
        const artist = makeEl(doc, 'div', 'fl-track-artist', 'skin-track-artist');
        const album = makeEl(doc, 'div', 'fl-track-album', 'skin-track-album');
        meta.append(title, artist, album);

        const likeBtn = makeIconBtn(doc, 'skin-like-btn', 'fl-btn-like', 'Like Track', ICON_HEART);
        likeBtn.setAttribute('aria-pressed', 'false');

        card.append(art, meta, likeBtn);
        return { card, likeBtn };
    }

    function buildVisualizer(doc) {
        const vis = makeEl(doc, 'div', 'fl-visualizer', 'skin-visualizer');
        vis.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < 8; i++) {
            const bar = makeEl(doc, 'span', 'fl-vis-bar');
            bar.style.setProperty('--fl-vis-bar-idx', String(i));
            vis.appendChild(bar);
        }
        return vis;
    }

    function buildControlsDeck(doc) {
        const deck = makeEl(doc, 'footer', 'fl-controls-deck', 'ui-container');

        const progressRow = makeEl(doc, 'div', 'fl-progress-row');
        const curTime = makeEl(doc, 'span', 'fl-time-current', 'skin-time-current');
        curTime.textContent = '00:00';
        const seeker = makeEl(doc, 'div', 'fl-seeker-track', 'seeker-container');
        const bar = makeEl(doc, 'div', 'fl-seeker-fill', 'seeker-bar');
        seeker.appendChild(bar);
        const durTime = makeEl(doc, 'span', 'fl-time-duration', 'skin-time-duration');
        durTime.textContent = '00:00';
        progressRow.append(curTime, seeker, durTime);

        const utilRow = makeEl(doc, 'div', 'fl-utility-row');
        const fontDec = makeEl(doc, 'button', 'btn fl-btn fl-btn-font-dec', 'skin-font-dec');
        fontDec.type = 'button';
        fontDec.textContent = 'A-';
        fontDec.title = 'Smaller Lyrics';
        const fontInc = makeEl(doc, 'button', 'btn fl-btn fl-btn-font-inc', 'skin-font-inc');
        fontInc.type = 'button';
        fontInc.textContent = 'A+';
        fontInc.title = 'Larger Lyrics';
        const muteBtn = makeIconBtn(doc, 'mute-btn', 'fl-btn-mute', 'Mute / Unmute', fl.ICON_VOL_HIGH);
        const ccBtn = makeIconBtn(doc, 'cc-btn', 'fl-btn-cc', 'Translate Lyrics', ICON_CC);
        utilRow.append(fontDec, fontInc, muteBtn, ccBtn);

        const ctrlRow = makeEl(doc, 'div', 'fl-controls-row', 'controls');
        const shuffleBtn = makeIconBtn(doc, 'skin-shuffle-btn', 'fl-btn-shuffle', 'Shuffle', ICON_SHUFFLE);
        const prevBtn = makeIconBtn(doc, 'prev', 'fl-btn-prev', 'Previous', ICON_PREV);
        const playBtn = makeIconBtn(doc, 'playpause', 'fl-btn-play', 'Play / Pause', fl.ICON_PAUSE);
        const nextBtn = makeIconBtn(doc, 'next', 'fl-btn-next', 'Next', ICON_NEXT);
        const repeatBtn = makeIconBtn(doc, 'skin-repeat-btn', 'fl-btn-repeat', 'Repeat', ICON_REPEAT);
        ctrlRow.append(shuffleBtn, prevBtn, playBtn, nextBtn, repeatBtn);

        deck.append(progressRow, utilRow, ctrlRow);
        return { deck, seeker, fontDec, fontInc, muteBtn, ccBtn, shuffleBtn, prevBtn, playBtn, nextBtn, repeatBtn };
    }

    function bindSeekerEvents(seeker, tooltip, getAdapter) {
        seeker.addEventListener('click', (e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            getAdapter()?.seek(percent);
        });

        seeker.addEventListener('mousemove', (e) => {
            const rect = seeker.getBoundingClientRect();
            const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const state = fl.getPlayerState();
            tooltip.textContent = fl.formatTime(percent * (state.duration || 0));
            const winW = fl.pipWin.innerWidth;
            const winH = fl.pipWin.innerHeight;
            const tipW = tooltip.offsetWidth || 36;
            tooltip.style.left = `${Math.max(tipW / 2, Math.min(winW - tipW / 2, rect.left + percent * rect.width))}px`;
            tooltip.style.bottom = `${winH - rect.top + 6}px`;
            tooltip.style.opacity = '1';
        });

        seeker.addEventListener('mouseleave', () => {
            tooltip.style.opacity = '0';
        });
    }

    function bindPlaybackControls(refs, tooltip) {
        const getAdapter = () => fl.getActiveAdapter?.();

        refs.prevBtn.addEventListener('click', () => getAdapter()?.clickPrev());
        refs.nextBtn.addEventListener('click', () => getAdapter()?.clickNext());
        refs.playBtn.addEventListener('click', () => getAdapter()?.clickPlayPause());
        refs.muteBtn.addEventListener('click', () => getAdapter()?.toggleMute());
        refs.shuffleBtn.addEventListener('click', () => getAdapter()?.clickShuffle?.());
        refs.repeatBtn.addEventListener('click', () => getAdapter()?.clickRepeat?.());
        refs.likeBtn.addEventListener('click', () => getAdapter()?.clickLike?.());

        refs.backBtn.addEventListener('click', () => {
            chrome.runtime.sendMessage({ type: 'FOCUS_TAB' });
            fl.pipWin?.close();
        });

        refs.ccBtn.addEventListener('click', () => {
            fl.showTranslation = !fl.showTranslation;
            FLYING_LYRICS.storage.set({ showTranslation: fl.showTranslation });
            fl.updateCCButtonState();
            if (typeof fl.renderSkinLyrics === 'function') {
                fl.renderSkinLyrics(fl.lastSkinActiveIdx || 0, fl.isWaitingState, true);
            }
            if (fl.showTranslation && typeof fl.translateExistingLyrics === 'function') {
                fl.translateExistingLyrics();
            }
        });

        const adjustScale = (delta) => {
            const next = Math.max(0.7, Math.min(1.6, +((fl.skinFontScale || 1) + delta).toFixed(2)));
            fl.skinFontScale = next;
            fl.pipWin?.document?.documentElement?.style.setProperty('--fl-font-scale', String(next));
            FLYING_LYRICS.storage.set({ skinFontScale: next });
        };
        refs.fontDec.addEventListener('click', () => adjustScale(-0.1));
        refs.fontInc.addEventListener('click', () => adjustScale(0.1));
        bindSeekerEvents(refs.seeker, tooltip, getAdapter);
    }

    /**
     * Builds the semantic Skin Mode DOM shell inside the Document PiP window.
     * Strictly uses createElement & textContent (DOM API only).
     */
    fl.injectSkinStructure = function () {
        if (!fl.pipWin) return;
        const doc = fl.pipWin.document;
        doc.body.className = 'fl-skin-root';

        const shell = makeEl(doc, 'div', 'fl-skin-shell');
        const deco1 = makeEl(doc, 'div', 'fl-deco-1');
        deco1.setAttribute('aria-hidden', 'true');
        const deco2 = makeEl(doc, 'div', 'fl-deco-2');
        deco2.setAttribute('aria-hidden', 'true');

        const { header, backBtn } = buildHeader(doc);
        const { card, likeBtn } = buildTrackCard(doc);
        const visualizer = buildVisualizer(doc);

        const viewport = makeEl(doc, 'main', 'fl-lyrics-viewport', 'skin-lyrics-viewport');
        const list = makeEl(doc, 'div', 'fl-lyrics-list', 'skin-lyrics-list');
        viewport.appendChild(list);

        const deckRefs = buildControlsDeck(doc);
        shell.append(deco1, deco2, header, card, visualizer, viewport, deckRefs.deck);

        const sizeWarning = makeEl(doc, 'div', 'fl-size-warning', 'size-warning');
        const warnPill = makeEl(doc, 'div', 'fl-size-warning-pill');
        const warnTitle = makeEl(doc, 'span');
        warnTitle.textContent = 'Window too small';
        warnPill.appendChild(warnTitle);
        const warnSub = makeEl(doc, 'div', 'fl-size-warning-sub');
        warnSub.textContent = 'Please resize the window to view lyrics properly.';
        sizeWarning.append(warnPill, warnSub);

        const tooltip = makeEl(doc, 'div', 'fl-seeker-tooltip', 'seeker-tooltip');
        doc.body.replaceChildren(shell, sizeWarning, tooltip);

        bindPlaybackControls({ ...deckRefs, backBtn, likeBtn }, tooltip);
        fl.updateCCButtonState();
    };
})();
