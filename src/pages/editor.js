(() => {
    const themeDefaults = {
        popupBgAnimation: false,
        popupColor1: '#06b6d4',
        popupColor2: '#f472b6',
        popupColor3: '#f6cfa8',
        galaxyMode: false
    };

    function hexToRgba(hex, alpha) {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    function getContrastColor(hex) {
        if (!hex || hex.length < 7) return '#ffffff';
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;
        return (yiq >= 170) ? '#1e1b2e' : '#ffffff';
    }

    function getReadableForeground(hex) {
        if (!hex || hex.length < 7) return '#1e1b2e';
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;

        if (yiq > 145) {
            // Darken bright/pastel accents toward #1e1b2e for legibility on light frosted glass
            const dr = Math.max(0, Math.round(r * 0.45 + 30 * 0.55));
            const dg = Math.max(0, Math.round(g * 0.45 + 27 * 0.55));
            const db = Math.max(0, Math.round(b * 0.45 + 46 * 0.55));
            return `#${dr.toString(16).padStart(2, '0')}${dg.toString(16).padStart(2, '0')}${db.toString(16).padStart(2, '0')}`;
        }
        return hex;
    }

    function setAccentTokens(root, slotName, aliasName, val, contrast, fore) {
        root.style.setProperty(`--accent-${slotName}`, val);
        root.style.setProperty(`--accent-${slotName}-contrast`, contrast);
        root.style.setProperty(`--accent-${slotName}-foreground`, fore);
        root.style.setProperty(`--raw-accent-${slotName}`, val);
        const suffix = aliasName ? `-${aliasName}` : '';
        root.style.setProperty(`--accent${suffix}`, val);
        root.style.setProperty(`--accent${suffix}-contrast`, contrast);
        root.style.setProperty(`--accent${suffix}-foreground`, fore);
        root.style.setProperty(`--raw-accent${suffix}`, val);
    }

    function applyTheme(theme) {
        const root = document.documentElement;
        const c1 = theme.popupColor1 || themeDefaults.popupColor1;
        const c2 = theme.popupColor2 || themeDefaults.popupColor2;
        const c3 = theme.popupColor3 || themeDefaults.popupColor3;
        const bgAnim = theme.popupBgAnimation !== undefined ? theme.popupBgAnimation : themeDefaults.popupBgAnimation;
        const galaxyMode = theme.galaxyMode ?? false;

        setAccentTokens(root, '1', '', c1, getContrastColor(c1), getReadableForeground(c1));
        setAccentTokens(root, '2', 'blue', c2, getContrastColor(c2), getReadableForeground(c2));
        setAccentTokens(root, '3', 'green', c3, getContrastColor(c3), getReadableForeground(c3));

        root.style.setProperty('--accent-bg', hexToRgba(c1, 0.10));
        root.style.setProperty('--accent-glow', hexToRgba(c1, 0.35));

        document.body.classList.toggle('bg-frozen', !bgAnim);
        root.classList.toggle('theme-classic', !galaxyMode);
    }

    function revealEditorBody() {
        document.body.classList.add('loaded');
        setTimeout(() => document.body.classList.remove('preload'), 100);
    }

    function initThemeSync() {
        const storage = window.FLYING_LYRICS?.storage;
        if (storage) {
            storage.get(themeDefaults, (theme) => {
                applyTheme(theme);
                revealEditorBody();
            });
        } else {
            revealEditorBody();
        }

        chrome.storage.onChanged.addListener((changes) => {
            const themeKeys = ['popupColor1', 'popupColor2', 'popupColor3', 'popupBgAnimation', 'galaxyMode'];
            if (themeKeys.some(key => key in changes) && window.FLYING_LYRICS?.storage) {
                window.FLYING_LYRICS.storage.get(themeDefaults, applyTheme);
            }
        });
    }

    function queryActiveTrackLyrics(state, elements, updateSaveButtonState) {
        chrome.tabs.query({ url: ["*://open.spotify.com/*", "*://music.youtube.com/*"] }, (tabs) => {
            tabs.forEach(tab => {
                if (!tab.id) return;

                chrome.tabs.sendMessage(tab.id, { type: 'GET_CURRENT_TRACK' }, (response) => {
                    if (chrome.runtime.lastError || state.currentTrackFound) return;
                    if (response && response.artist && response.title) {
                        state.currentTrackFound = true;
                        state.currentArtist = response.artist;
                        state.currentTitle = response.title;
                        elements.subtitle.textContent = `Editing: ${response.artist} - ${response.title}`;
                    }
                });

                chrome.tabs.sendMessage(tab.id, { type: 'GET_LYRIC_LRC' }, (response) => {
                    if (chrome.runtime.lastError) return;
                    if (response && response.lrcText !== undefined) {
                        elements.editor.value = response.lrcText;
                        state.lastSavedText = response.lrcText;
                        updateSaveButtonState();
                    }
                });
            });
        });
    }

    function broadcastLyricsUpdate(rawText) {
        const changes = { lyricOverride: { type: 'local', data: rawText } };
        chrome.tabs.query({ url: ["*://open.spotify.com/*", "*://music.youtube.com/*"] }, (tabs) => {
            tabs.forEach(tab => {
                if (!tab.id) return;
                chrome.tabs.sendMessage(tab.id, { type: 'SETTINGS_UPDATE', payload: changes }, () => {
                    void chrome.runtime.lastError;
                });
            });
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        const elements = {
            subtitle: document.getElementById('track-subtitle'),
            editor: document.getElementById('lyric-editor'),
            saveBtn: document.getElementById('save-btn'),
            toast: document.getElementById('status-toast')
        };
        const state = {
            currentTrackFound: false,
            lastSavedText: '',
            currentArtist: '',
            currentTitle: ''
        };

        const updateSaveButtonState = () => {
            elements.saveBtn.disabled = (elements.editor.value === state.lastSavedText);
        };

        const saveLyrics = () => {
            if (elements.editor.value === state.lastSavedText) return;
            state.lastSavedText = elements.editor.value;
            updateSaveButtonState();
            broadcastLyricsUpdate(state.lastSavedText);

            elements.toast.classList.add('show');
            setTimeout(() => elements.toast.classList.remove('show'), 2000);

            elements.saveBtn.classList.add('saved');
            setTimeout(() => elements.saveBtn.classList.remove('saved'), 800);
        };

        initThemeSync();
        updateSaveButtonState();
        queryActiveTrackLyrics(state, elements, updateSaveButtonState);

        elements.editor.addEventListener('input', updateSaveButtonState);
        elements.saveBtn.addEventListener('click', saveLyrics);

        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                e.preventDefault();
                saveLyrics();
            }
        });

        window.addEventListener('beforeunload', (e) => {
            if (elements.editor.value !== state.lastSavedText) {
                e.preventDefault();
                e.returnValue = '';
            }
        });

        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            if (message.type === 'GET_EDITOR_STATUS') {
                sendResponse({ artist: state.currentArtist, title: state.currentTitle });
            }
        });
    });
})();
