// =========================================================
//  popup-permissions.js
//  Cross-browser WebExtension host permission helper.
//  Zero dependency on popup-state.js so welcome.html and
//  popup.html can both load it standalone.
// =========================================================

window.FLYING_LYRICS = window.FLYING_LYRICS || {};

(() => {
    const CORE_ORIGINS = [
        '*://open.spotify.com/*',
        '*://music.youtube.com/*',
        'https://lrclib.net/*',
        'https://music.163.com/*',
        'https://*.kugou.com/*',
        'https://translate.googleapis.com/*',
        'https://api.mymemory.translated.net/*',
        'https://i.scdn.co/*',
        'https://*.spotifycdn.com/*',
        'https://*.googleusercontent.com/*',
        'https://*.ggpht.com/*',
        'https://*.ytimg.com/*'
    ];

    const COMMUNITY_ORIGINS = [
        'https://crlyzd.github.io/*',
        'https://raw.githubusercontent.com/*',
        'https://gist.githubusercontent.com/*'
    ];

    function getApi() {
        if (typeof browser !== 'undefined' && browser?.permissions?.contains && browser?.permissions?.request) {
            return { api: browser.permissions, isPromiseNative: true };
        }
        if (typeof chrome !== 'undefined' && chrome?.permissions?.contains && chrome?.permissions?.request) {
            return { api: chrome.permissions, isPromiseNative: false };
        }
        return null;
    }

    function isUnsupportedError(err) {
        const msg = String(err?.message || err || '');
        return /not optional|optional/i.test(msg);
    }

    function containsViaCallback(api, origins) {
        return new Promise((resolve) => {
            const onDone = (granted) => {
                resolve(chrome.runtime?.lastError ? true : Boolean(granted));
            };
            try {
                api.contains({ origins }, onDone);
            } catch {
                resolve(true);
            }
        });
    }

    function requestViaCallback(api, origins) {
        return new Promise((resolve) => {
            const onDone = (granted) => {
                const err = chrome.runtime?.lastError;
                resolve(err
                    ? { granted: false, unsupported: isUnsupportedError(err) }
                    : { granted: Boolean(granted) });
            };
            try {
                api.request({ origins }, onDone);
            } catch (err) {
                resolve({ granted: false, unsupported: isUnsupportedError(err) });
            }
        });
    }

    function hasOrigins(origins) {
        if (!Array.isArray(origins) || origins.length === 0) {
            return Promise.resolve(true);
        }
        const apiInfo = getApi();
        if (!apiInfo) return Promise.resolve(true);
        if (!apiInfo.isPromiseNative) {
            return containsViaCallback(apiInfo.api, origins);
        }
        return Promise.resolve()
            .then(() => apiInfo.api.contains({ origins }))
            .then((res) => Boolean(res))
            .catch(() => true);
    }

    // Must invoke api.request() synchronously on the caller's first tick
    // so Firefox preserves the user-gesture token.
    function requestOriginsSync(origins) {
        if (!Array.isArray(origins) || origins.length === 0) {
            return Promise.resolve({ granted: true });
        }
        const apiInfo = getApi();
        if (!apiInfo) return Promise.resolve({ granted: true });
        if (!apiInfo.isPromiseNative) {
            return requestViaCallback(apiInfo.api, origins);
        }
        try {
            return Promise.resolve(apiInfo.api.request({ origins })).then(
                (granted) => ({ granted: Boolean(granted) }),
                (err) => ({ granted: false, unsupported: isUnsupportedError(err) })
            );
        } catch (err) {
            return Promise.resolve({ granted: false, unsupported: isUnsupportedError(err) });
        }
    }

    async function getMissingStatus() {
        const [hasCore, hasCommunity] = await Promise.all([
            hasOrigins(CORE_ORIGINS),
            hasOrigins(COMMUNITY_ORIGINS)
        ]);
        return {
            hasCore,
            hasCommunity,
            hasAll: hasCore && hasCommunity
        };
    }

    function getMissingOriginsList(status) {
        if (!status) return [];
        const missing = [];
        if (!status.hasCore) missing.push(...CORE_ORIGINS);
        if (!status.hasCommunity) missing.push(...COMMUNITY_ORIGINS);
        return missing;
    }

    window.FLYING_LYRICS.permissions = {
        CORE_ORIGINS,
        COMMUNITY_ORIGINS,
        hasOrigins,
        requestOriginsSync,
        getMissingStatus,
        getMissingOriginsList
    };
})();
