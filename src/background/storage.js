// src/background/storage.js

(function () {
    const globalScope = typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : window);
    globalScope.FLYING_LYRICS = globalScope.FLYING_LYRICS || {};

    function partitionSetItems(items, syncKeys, cloudSync) {
        const syncItems = {};
        const localItems = {};
        let hasSync = false;
        let hasLocal = false;

        for (const [key, val] of Object.entries(items)) {
            if (key !== 'cloudSyncEnabled' && cloudSync && syncKeys.has(key)) {
                syncItems[key] = val;
                hasSync = true;
            } else {
                localItems[key] = val;
                hasLocal = true;
            }
        }
        return { syncItems, localItems, hasSync, hasLocal };
    }

    function writeLocalItems(localItems, done) {
        chrome.storage.local.set(localItems, () => {
            const err = chrome.runtime.lastError || null;
            if (err) {
                console.warn('[Flying Lyrics] chrome.storage.local.set failed:', err);
            }
            done(err);
        });
    }

    function writeSyncWithFallback(syncItems, done) {
        chrome.storage.sync.set(syncItems, () => {
            if (!chrome.runtime.lastError) {
                done(null);
                return;
            }
            console.warn('[Flying Lyrics] chrome.storage.sync.set failed, falling back to local:', chrome.runtime.lastError);
            writeLocalItems(syncItems, done);
        });
    }

    function readRawArea(area, query, label, done) {
        area.get(query, (res) => {
            if (chrome.runtime.lastError) {
                console.warn(`[Flying Lyrics] ${label} failed:`, chrome.runtime.lastError);
                done({});
                return;
            }
            done(res || {});
        });
    }

    function readDefaultsArea(area, query, label, done) {
        area.get(query, (res) => {
            if (chrome.runtime.lastError || !res) {
                if (chrome.runtime.lastError) {
                    console.warn(`[Flying Lyrics] ${label} failed, using defaults:`, chrome.runtime.lastError);
                }
                done({ ...query });
                return;
            }
            done({ ...query, ...res });
        });
    }

    const storage = {
        // List of keys to store in chrome.storage.sync
        syncKeys: new Set([
            'showTranslation',
            'translationLang',
            'globalSyncOffset',
            'autoLaunch',
            'customFont',
            'fontSize',
            'bgBlur',
            'bgDarkness',
            'coverMode',
            'glowEnabled',
            'glowStyle',
            'spotlightEnabled',
            'lyricShadowEnabled',
            'lyricAlignment',
            'lineSpacing',
            'verticalAnchor',
            'albumCoverMode',
            'pipMode',
            'recentFonts',
            'popupBgAnimation',
            'popupColor1',
            'popupColor2',
            'popupColor3',
            'galaxyMode',
            'fluidScrolling',
            'ecoMode',
            'themeAccent',
            'skinPreset',
            'skinFontScale',
            'skinLowQualityAssets'
        ]),

        get(keys, callback) {
            chrome.storage.local.get('cloudSyncEnabled', (syncStatus) => {
                void chrome.runtime.lastError;
                const cloudSync = syncStatus?.cloudSyncEnabled !== false;

                // Case 1: keys is null (retrieve all)
                if (keys === null) {
                    let syncItems = {};
                    let localItems = {};
                    let pending = 2;
                    const done = () => {
                        if (--pending === 0 && callback) {
                            callback(cloudSync ? { ...localItems, ...syncItems } : { ...syncItems, ...localItems });
                        }
                    };
                    readRawArea(chrome.storage.sync, null, 'storage.sync.get(null)', (r) => { syncItems = r; done(); });
                    readRawArea(chrome.storage.local, null, 'storage.local.get(null)', (r) => { localItems = r; done(); });
                    return;
                }

                // Case 2: keys is a single key string
                if (typeof keys === 'string') {
                    const useSync = cloudSync && this.syncKeys.has(keys);
                    const area = useSync ? chrome.storage.sync : chrome.storage.local;
                    readRawArea(area, keys, `storage.${useSync ? 'sync' : 'local'}.get(${keys})`, (r) => {
                        if (callback) callback(r);
                    });
                    return;
                }

                // Case 3: keys is an array
                if (Array.isArray(keys)) {
                    const syncQuery = keys.filter(k => cloudSync && this.syncKeys.has(k));
                    const localQuery = keys.filter(k => !(cloudSync && this.syncKeys.has(k)));
                    let pending = (syncQuery.length ? 1 : 0) + (localQuery.length ? 1 : 0);
                    if (pending === 0) {
                        if (callback) callback({});
                        return;
                    }

                    let syncResult = {};
                    let localResult = {};
                    const done = () => {
                        if (--pending !== 0 || !callback) return;
                        const merged = {};
                        for (const key of keys) {
                            merged[key] = (cloudSync && this.syncKeys.has(key)) ? syncResult[key] : localResult[key];
                        }
                        callback(merged);
                    };

                    if (syncQuery.length) {
                        readRawArea(chrome.storage.sync, syncQuery, 'storage.sync.get(array)', (r) => { syncResult = r; done(); });
                    }
                    if (localQuery.length) {
                        readRawArea(chrome.storage.local, localQuery, 'storage.local.get(array)', (r) => { localResult = r; done(); });
                    }
                    return;
                }

                // Case 4: keys is an object with default values
                if (typeof keys === 'object' && keys !== null) {
                    const syncQuery = {};
                    const localQuery = {};
                    for (const [key, val] of Object.entries(keys)) {
                        if (cloudSync && this.syncKeys.has(key)) syncQuery[key] = val;
                        else localQuery[key] = val;
                    }

                    const hasSync = Object.keys(syncQuery).length > 0;
                    const hasLocal = Object.keys(localQuery).length > 0;
                    let pending = (hasSync ? 1 : 0) + (hasLocal ? 1 : 0);
                    if (pending === 0) {
                        if (callback) callback({});
                        return;
                    }

                    let syncResult = {};
                    let localResult = {};
                    const done = () => {
                        if (--pending === 0 && callback) callback({ ...localResult, ...syncResult });
                    };

                    if (hasSync) {
                        readDefaultsArea(chrome.storage.sync, syncQuery, 'storage.sync.get(object)', (r) => { syncResult = r; done(); });
                    }
                    if (hasLocal) {
                        readDefaultsArea(chrome.storage.local, localQuery, 'storage.local.get(object)', (r) => { localResult = r; done(); });
                    }
                }
            });
        },

        set(items, callback) {
            chrome.storage.local.get('cloudSyncEnabled', (syncStatus) => {
                void chrome.runtime.lastError;
                const cloudSync = syncStatus?.cloudSyncEnabled !== false;
                const { syncItems, localItems, hasSync, hasLocal } = partitionSetItems(items, this.syncKeys, cloudSync);

                let pending = (hasSync ? 1 : 0) + (hasLocal ? 1 : 0);
                if (pending === 0) {
                    if (callback) callback(null);
                    return;
                }

                let setError = null;
                const done = (err) => {
                    if (err && !setError) setError = err;
                    pending--;
                    if (pending === 0 && callback) callback(setError);
                };

                if (hasSync) writeSyncWithFallback(syncItems, done);
                if (hasLocal) writeLocalItems(localItems, done);
            });
        },

        remove(keys, callback) {
            chrome.storage.local.get('cloudSyncEnabled', (syncStatus) => {
                void chrome.runtime.lastError;
                const cloudSync = syncStatus?.cloudSyncEnabled !== false;

                if (typeof keys === 'string') {
                    if (cloudSync && this.syncKeys.has(keys)) {
                        chrome.storage.sync.remove(keys, callback);
                    } else {
                        chrome.storage.local.remove(keys, callback);
                    }
                    return;
                }

                if (Array.isArray(keys)) {
                    const syncKeysToRemove = [];
                    const localKeysToRemove = [];
                    for (const key of keys) {
                        if (cloudSync && this.syncKeys.has(key)) {
                            syncKeysToRemove.push(key);
                        } else {
                            localKeysToRemove.push(key);
                        }
                    }

                    let pending = (syncKeysToRemove.length ? 1 : 0) + (localKeysToRemove.length ? 1 : 0);
                    if (pending === 0) {
                        if (callback) callback();
                        return;
                    }

                    const decrement = () => {
                        pending--;
                        if (pending === 0 && callback) {
                            callback();
                        }
                    };

                    if (syncKeysToRemove.length) {
                        chrome.storage.sync.remove(syncKeysToRemove, decrement);
                    }
                    if (localKeysToRemove.length) {
                        chrome.storage.local.remove(localKeysToRemove, decrement);
                    }
                }
            });
        }
    };

    globalScope.FLYING_LYRICS.storage = storage;
})();
