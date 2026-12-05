(() => {
    const fl = window.FLYING_LYRICS;

    let lastCardKey = '';

    function ensureStyleNode(doc, id) {
        let node = doc.getElementById(id);
        if (!node) {
            node = doc.createElement('style');
            node.id = id;
            doc.head.appendChild(node);
        }
        return node;
    }

    /**
     * Applies the active preset stylesheet or sanitized custom CSS
     * and zoom scale to the Skin PiP window.
     */
    fl.applySkinTheme = function () {
        if (!fl.pipWin || fl.pipWin.closed || fl.activePipType !== 'skin') return;
        const doc = fl.pipWin.document;
        const preset = fl.skinPreset || 'cyberpunk';

        doc.body.dataset.flSkin = preset;
        doc.body.dataset.flEco = String(!!fl.ecoMode);
        doc.body.dataset.flFluid = String(!!fl.fluidScrolling);
        doc.documentElement.style.setProperty('--fl-font-scale', String(fl.skinFontScale || 1.0));

        let presetLink = doc.getElementById('fl-skin-preset-css');
        const userStyle = ensureStyleNode(doc, 'fl-skin-user-css');

        if (preset === 'custom') {
            if (presetLink) presetLink.remove();
            const sanitized = typeof fl.sanitizeSkinCss === 'function'
                ? fl.sanitizeSkinCss(fl.customSkinCss || '')
                : { css: fl.customSkinCss || '' };
            userStyle.textContent = sanitized.css;
        } else {
            userStyle.textContent = '';
            if (!presetLink) {
                presetLink = doc.createElement('link');
                presetLink.id = 'fl-skin-preset-css';
                presetLink.rel = 'stylesheet';
                doc.head.appendChild(presetLink);
            }
            const nextHref = chrome.runtime.getURL(`src/content/skins/presets/${preset}.css`);
            if (presetLink.href !== nextHref) {
                presetLink.href = nextHref;
            }
        }
    };

    fl.resetSkinCardCache = function () {
        lastCardKey = '';
    };

    /**
     * Updates the Skin Mode track card (title, artist, album, cover art) only on diff.
     *
     * @param {{ title?: string, artist?: string, album?: string } | null} meta
     * @param {string} coverArtUrl
     */
    fl.updateSkinTrackCard = function (meta, coverArtUrl) {
        if (!fl.pipWin || fl.pipWin.closed || fl.activePipType !== 'skin') return;
        const doc = fl.pipWin.document;
        const hasTitle = Boolean(meta?.title);
        const title = hasTitle ? meta.title : 'Waiting for music...';
        const artist = meta?.artist || 'Flying Lyrics';
        const album = meta?.album || '';
        const art = hasTitle && coverArtUrl ? coverArtUrl : '';

        const key = `${title}|${artist}|${album}|${art}`;
        if (key === lastCardKey) return;
        lastCardKey = key;

        const titleEl = fl._els?.skinTitle || doc.getElementById('skin-track-title');
        const artistEl = fl._els?.skinArtist || doc.getElementById('skin-track-artist');
        const albumEl = fl._els?.skinAlbum || doc.getElementById('skin-track-album');
        const artEl = fl._els?.skinArt || doc.getElementById('skin-cover-art');

        if (titleEl) titleEl.textContent = title;
        if (artistEl) artistEl.textContent = artist;
        if (albumEl) albumEl.textContent = album;
        if (artEl) {
            if (art) {
                if (artEl.getAttribute('src') !== art) artEl.src = art;
                if (artEl.complete && artEl.naturalWidth > 1) artEl.classList.remove('is-empty');
            } else {
                artEl.classList.add('is-empty');
                artEl.removeAttribute('src');
            }
        }
    };
})();
