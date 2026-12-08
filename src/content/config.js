// src/content/config.js

window.FLYING_LYRICS = window.FLYING_LYRICS || {};

function getBrowserDefaultLanguage() {
    const supportedCodes = [
        'ar', 'be', 'bs', 'bg', 'zh-CN', 'zh-TW', 'hr', 'cs', 'en', 'fr',
        'de', 'id', 'it', 'ja', 'ko', 'ku', 'mk', 'fa', 'pl', 'pt',
        'ru', 'sr', 'sk', 'sl', 'es', 'th', 'tr', 'uk', 'vi'
    ];
    
    const preferences = [];
    if (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function') {
        preferences.push(chrome.i18n.getUILanguage());
    }
    if (typeof navigator !== 'undefined') {
        if (Array.isArray(navigator.languages)) {
            preferences.push(...navigator.languages);
        }
        if (navigator.language) {
            preferences.push(navigator.language);
        }
    }
    
    for (const lang of preferences) {
        if (!lang) continue;
        const normalized = lang.toLowerCase();
        
        // Exact matches for Chinese dialects
        if (normalized === 'zh-cn' || normalized === 'zh-hans' || normalized === 'zh-sg' || normalized === 'zh-my') return 'zh-CN';
        if (normalized === 'zh-tw' || normalized === 'zh-hk' || normalized === 'zh-mo' || normalized === 'zh-hant') return 'zh-TW';
        
        // Exact match check
        const exactMatch = supportedCodes.find(code => code.toLowerCase() === normalized);
        if (exactMatch) return exactMatch;
        
        // Base match (e.g. "en-US" -> "en")
        const base = normalized.split('-')[0];
        if (base === 'zh') {
            return 'zh-CN';
        }
        const baseMatch = supportedCodes.find(code => code.toLowerCase() === base);
        if (baseMatch) return baseMatch;
    }
    
    return 'en';
}

// Unified User Preferences Defaults
window.FLYING_LYRICS.defaults = {
    // Functional Settings
    showTranslation: true,
    translationLang: getBrowserDefaultLanguage(),
    globalSyncOffset: 1000,
    autoLaunch: false,
    songOffsets: {},
    lyricsOverrides: {},
    ecoMode: true,
    fluidScrolling: false,

    // Visual Settings
    customFont: "'Fredoka', sans-serif",
    fontSize: 26,
    bgBlur: 2,
    bgDarkness: 40,
    coverMode: 'fill',
    glowEnabled: false,
    glowStyle: 'theme',
    spotlightEnabled: false,
    lyricShadowEnabled: true,  // When true: full Gaussian shadow blur. When false: fast vector outline instead.
    lyricAlignment: 'center',
    lineSpacing: 4,  // vmin multiplier; UI step = actual - 2, so stored 4 = display step 2
    verticalAnchor: 5, // Default scale 1-10, mapped to offset
    albumCoverMode: false, // When true, forces centered art + hides lyrics, locks all visual settings
    pipMode: 'document',
    lastPipWidth: 200,
    lastPipHeight: 250,
    lastSkinPipWidth: 320,
    lastSkinPipHeight: 460,
    lastWindowPipWidth: 360,
    lastWindowPipHeight: 480,

    // Skin Mode Settings
    skinPreset: 'cyberpunk',
    skinFontScale: 1.0,
    customSkinCss: '',
    savedCustomSkins: [],
    
    // Popup Visuals Settings
    popupBgAnimation: false,
    galaxyMode: false,
    popupColor1: '#06b6d4',
    popupColor2: '#f472b6',
    popupColor3: '#f6cfa8'
};

window.FLYING_LYRICS.BUILTIN_SKIN_PRESETS = [
    'cyberpunk',
    'gta6',
    'eink',
    'arcade',
    'retro-hifi',
    'winamp-classic',
    'frutiger-aero',
    'walkman',
    'lofi-rain',
    'liquid-glass'
];

// O(1) set used by renderer and services to identify non-lyric status messages.
// Kept here so both modules share exactly one instance and one definition.
window.FLYING_LYRICS.SYSTEM_MSG_SET = new Set([
    "Waiting for music...",
    "No lyrics found",
    "Network Error",
    "Wait for it...",
    "No Lyrics Available"
]);

// Centralized getter to determine if the extension is in the "No Music" (waiting) state.
// Decoupled here so it can be reused safely by renderer.js and ui.js.
Object.defineProperty(window.FLYING_LYRICS, 'isWaitingState', {
    get: function () {
        return !!(this.lyricLines && this.lyricLines.length === 1 && 
                 (this.lyricLines[0].text === "Waiting for music..." || this.lyricLines[0].isWaitingPlaceholder));
    },
    configurable: true,
    enumerable: true
});

