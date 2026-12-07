// =========================================================
//  import.js
//  Dedicated settings restoration page for Firefox / desktop.
//  Resolves popup closure on file dialogs by operating in a tab.
// =========================================================

(() => {
    const SCRAMBLE_KEY = "flying_lyrics_backup_cipher_key";
    const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

    const DEFAULT_POPUP_COLORS = {
        popupColor1: '#06b6d4',
        popupColor2: '#f472b6',
        popupColor3: '#f6cfa8'
    };

    const ALLOWED_KEYS = {
        showTranslation:      'boolean',
        translationLang:      'string',
        globalSyncOffset:     'number',
        autoLaunch:           'boolean',
        customFont:           'string',
        fontSize:             'number',
        bgBlur:               'number',
        bgDarkness:           'number',
        coverMode:            'string',
        glowEnabled:          'boolean',
        glowStyle:            'string',
        spotlightEnabled:     'boolean',
        lyricShadowEnabled:   'boolean',
        lyricAlignment:       'string',
        lineSpacing:          'number',
        verticalAnchor:       'number',
        albumCoverMode:       'boolean',
        telemetryConsent:     'boolean',
        pipMode:              'string',
        cloudSyncEnabled:     'boolean',
        ecoMode:              'boolean',
        fluidScrolling:       'boolean',
        lastPipWidth:         'number',
        lastPipHeight:        'number',
        lastSkinPipWidth:     'number',
        lastSkinPipHeight:    'number',
        lastWindowPipWidth:   'number',
        lastWindowPipHeight:  'number',
        themeAccent:          'string',
        popupBgAnimation:     'boolean',
        galaxyMode:           'boolean',
        popupColor1:          'string',
        popupColor2:          'string',
        popupColor3:          'string',
        backupIncludeCache:   'boolean',
        skinPreset:           'string',
        skinFontScale:        'number',
        skinLowQualityAssets: 'boolean',
        customSkinCss:        'string',
        savedCustomSkins:     'object',
        recentFonts:          'object',
        lyricsOverrides:      'object',
        songOffsets:          'object',
        lyricsCache:          'object',
        userStats:            'object'
    };

    function unscramble(base64Text) {
        const binary = atob(base64Text);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i) ^ SCRAMBLE_KEY.charCodeAt(i % SCRAMBLE_KEY.length);
        }
        return new TextDecoder().decode(bytes);
    }

    function sanitizeSavedSkins(val) {
        if (!Array.isArray(val)) return undefined;
        // Keep in sync with window.FLYING_LYRICS.popup.MAX_SAVED_SKINS in src/popup/js/popup-constants.js
        const MAX_SAVED_SKINS = 30;
        return val
            .slice(0, MAX_SAVED_SKINS)
            .filter(s => s && typeof s.id === 'string' && typeof s.css === 'string')
            .map(s => ({
                id: s.id,
                name: typeof s.name === 'string' ? s.name : 'Saved Skin',
                css: s.css.slice(0, 163840),
                preview: typeof s.preview === 'string' ? s.preview : '',
                sourceUrl: typeof s.sourceUrl === 'string' ? s.sourceUrl : ''
            }));
    }

    function sanitizeNumberMap(val) {
        const clean = {};
        for (const [k, v] of Object.entries(val)) {
            if (typeof v !== 'number') return undefined;
            clean[k] = v;
        }
        return clean;
    }

    function sanitizeOverridesMap(val) {
        const clean = {};
        for (const [k, v] of Object.entries(val)) {
            if (typeof v !== 'string' && (typeof v !== 'object' || v === null)) return undefined;
            clean[k] = v;
        }
        return clean;
    }

    function sanitizeLyricsCache(val) {
        if (!Array.isArray(val.order) || typeof val.entries !== 'object' || val.entries === null) {
            return undefined;
        }
        const cleanCache = { order: [], entries: {} };
        for (const trackKey of val.order) {
            if (typeof trackKey !== 'string') continue;
            const entry = val.entries[trackKey];
            if (entry && typeof entry === 'object' && Array.isArray(entry.lines)) {
                cleanCache.order.push(trackKey);
                cleanCache.entries[trackKey] = entry;
            }
        }
        return cleanCache;
    }

    function sanitizeUserStats(val) {
        const tod = (typeof val.timeOfDayCounts === 'object' && val.timeOfDayCounts !== null)
            ? val.timeOfDayCounts
            : {};
        return {
            totalSynced: typeof val.totalSynced === 'number' ? val.totalSynced : 0,
            dailyStreak: typeof val.dailyStreak === 'number' ? val.dailyStreak : 0,
            hoursListening: typeof val.hoursListening === 'number' ? val.hoursListening : 0,
            lastSyncedDate: typeof val.lastSyncedDate === 'string' ? val.lastSyncedDate : '',
            timeOfDayCounts: {
                morning: typeof tod.morning === 'number' ? tod.morning : 0,
                afternoon: typeof tod.afternoon === 'number' ? tod.afternoon : 0,
                evening: typeof tod.evening === 'number' ? tod.evening : 0,
                night: typeof tod.night === 'number' ? tod.night : 0
            }
        };
    }

    function sanitizeObjectSetting(key, val) {
        if (val === null) return undefined;
        if (key === 'savedCustomSkins') return sanitizeSavedSkins(val);
        if (key === 'recentFonts') {
            return (Array.isArray(val) && val.every(item => typeof item === 'string')) ? val : undefined;
        }
        if (key === 'songOffsets') return sanitizeNumberMap(val);
        if (key === 'lyricsOverrides') return sanitizeOverridesMap(val);
        if (key === 'lyricsCache') return sanitizeLyricsCache(val);
        if (key === 'userStats') return sanitizeUserStats(val);
        return val;
    }

    function validateAndSanitize(importedSettings) {
        const cleanSettings = {};
        for (const [key, expectedType] of Object.entries(ALLOWED_KEYS)) {
            if (!(key in importedSettings)) continue;
            const val = importedSettings[key];
            if (typeof val !== expectedType) continue;

            if (expectedType === 'object') {
                const sanitized = sanitizeObjectSetting(key, val);
                if (sanitized !== undefined) cleanSettings[key] = sanitized;
                continue;
            }
            if (key in DEFAULT_POPUP_COLORS) {
                cleanSettings[key] = HEX_COLOR_RE.test(val) ? val : DEFAULT_POPUP_COLORS[key];
                continue;
            }
            cleanSettings[key] = val;
        }
        if ('galaxyMode' in cleanSettings) {
            for (const [colorKey, fallback] of Object.entries(DEFAULT_POPUP_COLORS)) {
                if (!cleanSettings[colorKey]) cleanSettings[colorKey] = fallback;
            }
        }
        return cleanSettings;
    }

    function showStatus(statusBox, message, isSuccess = true, details = '') {
        if (!statusBox) return;
        statusBox.className = `status-box ${isSuccess ? 'status-success' : 'status-error'}`;
        statusBox.style.display = 'block';
        statusBox.textContent = '';

        const strong = document.createElement('strong');
        strong.textContent = message;
        statusBox.appendChild(strong);

        if (details) {
            const detailsDiv = document.createElement('div');
            detailsDiv.className = 'status-details';
            detailsDiv.textContent = details;
            statusBox.appendChild(detailsDiv);
        }
    }

    function notifyActiveTabs(cleanSettings) {
        chrome.tabs.query({ url: ["*://open.spotify.com/*", "*://music.youtube.com/*"] }, (tabs) => {
            tabs?.forEach(tab => {
                if (!tab.id) return;
                chrome.tabs.sendMessage(tab.id, { type: 'SETTINGS_UPDATE', payload: cleanSettings }, () => {
                    void chrome.runtime.lastError;
                });
            });
        });
    }

    function handleBackupFile(file, storage, statusBox) {
        if (!file) return;
        if (!file.name.endsWith('.fly') && !file.name.endsWith('.txt')) {
            showStatus(statusBox, "Invalid file type", false, "Please choose a valid Flying Lyrics (.fly) backup file.");
            return;
        }

        showStatus(statusBox, "Processing backup file...", true, file.name);
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const importedEnvelope = JSON.parse(unscramble(event.target.result.trim()));
                if (typeof importedEnvelope !== 'object' || importedEnvelope === null || importedEnvelope.__app !== "flying-lyrics") {
                    throw new Error("Invalid backup envelope");
                }
                const rawSettings = importedEnvelope.settings;
                if (typeof rawSettings !== 'object' || rawSettings === null) {
                    throw new Error("Missing settings object");
                }

                const cleanSettings = validateAndSanitize(rawSettings);
                const settingsCount = Object.keys(cleanSettings).length;
                const cachedTracks = cleanSettings.lyricsCache?.order?.length || 0;

                storage.set(cleanSettings, () => {
                    notifyActiveTabs(cleanSettings);
                    const cacheText = cachedTracks > 0 ? ` and ${cachedTracks} offline cached songs` : '';
                    showStatus(statusBox, "✔ Backup Restored Successfully!", true, `Loaded ${settingsCount} settings${cacheText}. Active music players updated.`);
                });
            } catch (err) {
                console.error("Backup restore failed:", err);
                showStatus(statusBox, "Failed to parse backup", false, "The file could not be decoded. Ensure it is a valid Flying Lyrics (.fly) backup.");
            }
        };
        reader.readAsText(file);
    }

    document.addEventListener('DOMContentLoaded', () => {
        const storage = window.FLYING_LYRICS?.storage;
        const dropZone = document.getElementById('drop-zone');
        const btnBrowse = document.getElementById('btn-browse');
        const fileInput = document.getElementById('file-input');
        const statusBox = document.getElementById('status-box');
        const btnClose = document.getElementById('btn-close');

        if (btnBrowse && fileInput) {
            btnBrowse.addEventListener('click', () => fileInput.click());
            fileInput.addEventListener('change', (e) => {
                const file = e.target.files?.[0];
                if (file) handleBackupFile(file, storage, statusBox);
            });
        }

        if (dropZone) {
            ['dragenter', 'dragover'].forEach(name => {
                dropZone.addEventListener(name, (e) => {
                    e.preventDefault();
                    dropZone.classList.add('drag-active');
                });
            });
            ['dragleave', 'drop'].forEach(name => {
                dropZone.addEventListener(name, (e) => {
                    e.preventDefault();
                    dropZone.classList.remove('drag-active');
                });
            });
            dropZone.addEventListener('drop', (e) => {
                const file = e.dataTransfer?.files?.[0];
                if (file) handleBackupFile(file, storage, statusBox);
            });
        }

        if (btnClose) {
            btnClose.addEventListener('click', () => window.close());
        }
    });
})();
