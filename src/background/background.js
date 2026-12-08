// Import telemetry module, romanizer helper, and modular search engine components
// When running in a Service Worker (Chromium), load scripts dynamically; in Event Pages (Firefox), scripts are preloaded via manifest.
if (typeof importScripts === 'function') {
    importScripts(
        'storage.js',
        'analytics.js',
        'romanizer.js',
        'search/sanitizer.js',
        'search/scoring.js',
        'search/network.js',
        'search/providers/lrclib.js',
        'search/providers/netease.js',
        'search/providers/kugou.js',
        'searchEngine.js'
    );
}

// Detect unpacked developer environment (differentiating Chromium and Gecko AMO stores)
const isGeckoEngine = typeof navigator !== 'undefined' && navigator.userAgent.includes('Firefox');
let IS_DEV_MODE = !isGeckoEngine && !('update_url' in chrome.runtime.getManifest());
let devModeHydrationPromise = null;

function getDevFlagStorageArea() {
    return (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session)
        ? chrome.storage.session
        : chrome.storage.local;
}

function persistDevTemporaryFlag(enabled) {
    if (!isGeckoEngine) return;
    try {
        const area = getDevFlagStorageArea();
        if (enabled) {
            area.set({ flDevTemporary: true }, () => { void chrome.runtime.lastError; });
        } else {
            area.remove('flDevTemporary', () => { void chrome.runtime.lastError; });
        }
    } catch (_) {}
}

function getIsDevMode() {
    if (!isGeckoEngine || IS_DEV_MODE) return Promise.resolve(IS_DEV_MODE);
    if (!devModeHydrationPromise) {
        devModeHydrationPromise = new Promise((resolve) => {
            try {
                getDevFlagStorageArea().get('flDevTemporary', (res) => {
                    if (!chrome.runtime.lastError && res?.flDevTemporary === true) {
                        IS_DEV_MODE = true;
                    }
                    resolve(IS_DEV_MODE);
                });
            } catch (_) {
                resolve(IS_DEV_MODE);
            }
        });
    }
    return devModeHydrationPromise;
}

// Hydrate persisted Firefox temporary dev-mode flag immediately on Event Page startup
getIsDevMode();

/**
 * Registers the uninstall feedback survey across Chrome and Firefox namespaces.
 */
function registerUninstallSurvey() {
    const UNINSTALL_URL = 'https://forms.gle/QW6mLFdV1JnkVuzx9';
    const runtimeApi = (typeof browser !== 'undefined' && browser.runtime) 
        ? browser.runtime 
        : chrome.runtime;

    if (runtimeApi && typeof runtimeApi.setUninstallURL === 'function') {
        try {
            const res = runtimeApi.setUninstallURL(UNINSTALL_URL);
            if (res && typeof res.catch === 'function') {
                res.catch(() => {});
            }
        } catch (_) {}
    }
}

// Initialise uninstall survey registration at background startup
registerUninstallSurvey();

chrome.runtime.onInstalled.addListener((details) => {
    registerUninstallSurvey();

    // In Firefox, onInstalled provides details.temporary (true for about:debugging / web-ext)
    const isDev = (details && typeof details.temporary === 'boolean')
        ? details.temporary
        : IS_DEV_MODE;

    if (isDev) {
        IS_DEV_MODE = true;
        devModeHydrationPromise = Promise.resolve(true);
        persistDevTemporaryFlag(true);
    } else if (isGeckoEngine) {
        IS_DEV_MODE = false;
        devModeHydrationPromise = Promise.resolve(false);
        persistDevTemporaryFlag(false);
    }

    FLYING_LYRICS.storage.get({ devSuppressOnboarding: true }, (items) => {
        const shouldSuppress = isDev && items.devSuppressOnboarding !== false;

        if (details.reason === 'install') {
            FLYING_LYRICS.storage.set({ 
                telemetryConsent: true,
                needsOnboardingTour: !shouldSuppress,
                onboardingTourStep: 0,
                firstInstalledAt: Date.now()
            }, () => {
                if (!shouldSuppress) {
                    chrome.tabs.create({
                        url: chrome.runtime.getURL('src/pages/welcome.html')
                    }, (tab) => {
                        if (tab && tab.id) {
                            FLYING_LYRICS.storage.set({ welcomeTabId: tab.id });
                        }
                    });
                } else {
                    console.log('[Flying Lyrics:Dev] Clean install detected — Welcome tab and auto-tour suppressed.');
                }
            });
        } else if (details.reason === 'update') {
            if (!shouldSuppress) {
                chrome.tabs.create({
                    url: chrome.runtime.getURL('src/pages/welcome.html?reason=update')
                });
            } else {
                console.log('[Flying Lyrics:Dev] Extension reload/update detected — Welcome tab and auto-tour suppressed.');
            }

            FLYING_LYRICS.storage.set({
                needsOnboardingTour: !shouldSuppress,
                onboardingTourStep: 0,
                hasReviewed: false,
                popupOpenCount: 0,
                snoozeUntilCount: 0,
                milestone7DayShown: false,
                reviewToastPending: false,
                reviewToastBaseTime: Date.now()
            });
        }
    });
});

// ─────────────────────────────────────────────────────────────────────────────

function getDevSearchSimulatorConfig(callback) {
    chrome.storage.local.get({
        devSearchProviders: null,
        devSearchLatency: false,
        devSimulateSearch: 'none'
    }, (items) => {
        if (chrome.runtime.lastError) {
            console.warn('[Flying Lyrics] getDevSearchSimulatorConfig failed:', chrome.runtime.lastError);
        }
        items = items || {};
        let providers = items.devSearchProviders;
        let latency = !!items.devSearchLatency;

        if (!providers && items.devSimulateSearch) {
            const sim = items.devSimulateSearch;
            providers = {
                lrclib: sim !== 'force_lrclib_down' && sim !== 'force_lrclib_netease_down' && sim !== 'force_all_down',
                netease: sim !== 'force_netease_down' && sim !== 'force_lrclib_netease_down' && sim !== 'force_all_down',
                kugou: sim !== 'force_kugou_down' && sim !== 'force_all_down'
            };
            if (sim === 'simulate_latency') latency = true;
        }

        callback({
            providers: {
                lrclib: providers?.lrclib !== false,
                netease: providers?.netease !== false,
                kugou: providers?.kugou !== false
            },
            latency
        });
    });
}

function withDevSearchConfig(callback) {
    getIsDevMode()
        .then((isDev) => {
            if (!isDev) {
                callback(null);
                return;
            }
            getDevSearchSimulatorConfig(callback);
        })
        .catch(() => callback(null));
}

function handleDirectProviderFetch(providerKey, runFetch, sendResponse) {
    withDevSearchConfig((devCfg) => {
        if (devCfg && !devCfg.providers[providerKey]) {
            sendResponse(null);
            return;
        }
        runFetch().then(sendResponse).catch(() => sendResponse(null));
    });
    return true;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // ── Telemetry event routing ──────────────────────────────────────────────
    if (message.type === 'TRACK_EVENT') {
        const { eventName, params } = message.payload;
        trackEvent(eventName, params)
            .then(success => sendResponse({ success }))
            .catch(() => sendResponse({ success: false }));
        return true;
    }

    if (message.type === 'FOCUS_TAB' && sender.tab) {
        // 1. Focus the tab itself
        chrome.tabs.update(sender.tab.id, { active: true });

        chrome.windows.update(sender.tab.windowId, { focused: true });

        sendResponse({ status: 'ok' });
    }

    // ── Direct Netease ID lookup (used by manual override resolution in services.js) ──
    if (message.type === 'FETCH_NETEASE') {
        const { id, timeoutMs } = message.payload;
        if (!id) { sendResponse(null); return false; }
        return handleDirectProviderFetch('netease', () => fetchNeteaseRaw(id, timeoutMs).then(res => ({
            lyric: typeof res === 'string' ? res : (res?.lyric || ''),
            tlyric: typeof res === 'object' ? (res?.tlyric || '') : '',
            romalrc: typeof res === 'object' ? (res?.romalrc || '') : '',
            id
        })), sendResponse);
    }

    // ── Direct LRCLIB ID lookup (used by manual override resolution in services.js) ──
    if (message.type === 'FETCH_LRCLIB') {
        const { id, timeoutMs } = message.payload;
        if (!id) { sendResponse(null); return false; }
        return handleDirectProviderFetch('lrclib', () => fetchLrcLibRaw(id, timeoutMs), sendResponse);
    }

    // ── Direct KuGou lookup (used by manual override resolution in services.js) ──
    if (message.type === 'FETCH_KUGOU') {
        const { id, accesskey, timeoutMs } = message.payload;
        if (!id || !accesskey) { sendResponse(null); return false; }
        return handleDirectProviderFetch('kugou', () => fetchKugouRaw(id, accesskey, timeoutMs), sendResponse);
    }

    // ── Unified Manual Search (called by popup.js) ────────────────────────────
    if (message.type === 'UNIFIED_SEARCH') {
        const { query, duration, cleanArtist, cleanTitle, timeoutMs } = message.payload;
        const run = (providers) => manualSearch(query, duration || 0, cleanArtist || '', cleanTitle || '', timeoutMs, providers)
            .then(({ results, hasTimeout, isNetworkError }) => sendResponse({ results, hasTimeout, isNetworkError }))
            .catch(() => sendResponse({ results: [], hasTimeout: false, isNetworkError: true }));

        withDevSearchConfig((devCfg) => {
            if (!devCfg) return run();
            const { providers, latency } = devCfg;
            if (!providers.lrclib && !providers.netease && !providers.kugou) {
                sendResponse({ results: [], hasTimeout: false, isNetworkError: true });
                return;
            }
            if (latency) setTimeout(() => run(providers), 5000);
            else run(providers);
        });
        return true;
    }

    // ── Unified Auto Search (called by services.js) ───────────────────────────
    if (message.type === 'UNIFIED_AUTO_SEARCH') {
        const { rawArtist, rawTitle, duration, timeoutMs } = message.payload;
        const run = (providers) => getBestAutoMatch(rawArtist || '', rawTitle || '', duration || 0, timeoutMs, providers)
            .then(result => sendResponse({ result }))
            .catch(() => sendResponse({ result: { rawLyric: null, source: null, synced: false, isNetworkError: true } }));

        withDevSearchConfig((devCfg) => {
            if (!devCfg) return run();
            const { providers, latency } = devCfg;
            if (!providers.lrclib && !providers.netease && !providers.kugou) {
                sendResponse({ result: { rawLyric: null, source: null, synced: false, isNetworkError: true } });
                return;
            }
            if (latency) setTimeout(() => run(providers), 5000);
            else run(providers);
        });
        return true;
    }

    // ── Translation & Network Fetch Bridge (CORS-safe for Firefox) ────────────
    if (message.type === 'FETCH_TRANSLATION_BATCH') {
        const { url, timeoutMs } = message.payload || {};
        if (!url) {
            sendResponse({ ok: false, error: 'No URL specified' });
            return false;
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs || 10000);

        fetch(url, { signal: controller.signal })
            .then(async (res) => {
                clearTimeout(timeout);
                if (!res.ok) {
                    sendResponse({ ok: false, status: res.status });
                    return;
                }
                const data = await res.json().catch(() => null);
                sendResponse({ ok: true, status: res.status, data });
            })
            .catch((err) => {
                clearTimeout(timeout);
                sendResponse({ ok: false, error: err.message, isTimeout: err.name === 'AbortError' });
            });

        return true;
    }

    // ── Open Standalone Detached Pop-out Window (Firefox / Window Mode) ──────
    if (message.type === 'OPEN_PIP_WINDOW') {
        const { width, height } = message.payload || {};
        chrome.windows.create({
            url: chrome.runtime.getURL('src/pages/pip.html'),
            type: 'popup',
            width: Math.max(280, parseInt(width) || 360),
            height: Math.max(300, parseInt(height) || 480)
        }, (win) => {
            sendResponse({ ok: true, windowId: win?.id });
        });
        return true;
    }
});

// Listen for tab removals to reload music tabs when the welcome page is closed
chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
    FLYING_LYRICS.storage.get(['welcomeTabId'], (result) => {
        if (result?.welcomeTabId === tabId) {
            // Reload any open Spotify or YouTube Music tabs so they load the content scripts
            chrome.tabs.query({}, (tabs) => {
                tabs.forEach(tab => {
                    if (tab.url && (tab.url.includes('open.spotify.com') || tab.url.includes('music.youtube.com'))) {
                        chrome.tabs.reload(tab.id);
                    }
                });
            });
            FLYING_LYRICS.storage.remove('welcomeTabId');
        }
    });
});

// Propagate remote Cloud Sync changes to active music player tabs in real-time
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace !== 'sync') return;

    const payload = {};
    for (const [key, change] of Object.entries(changes)) {
        payload[key] = change.newValue;
    }

    if (Object.keys(payload).length === 0) return;

    chrome.tabs.query({ url: ['*://open.spotify.com/*', '*://music.youtube.com/*'] }, (tabs) => {
        if (!tabs || chrome.runtime.lastError) return;
        tabs.forEach(tab => {
            if (tab.id) {
                chrome.tabs.sendMessage(tab.id, {
                    type: 'SETTINGS_UPDATE',
                    payload: payload
                }, () => {
                    if (chrome.runtime.lastError) {
                        // Tab may be suspended, discarded, or navigating; safely ignore
                    }
                });
            }
        });
    });
});

