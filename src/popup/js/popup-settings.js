// =========================================================
//  popup-settings.js
//  General configuration checkboxes, backup export/import handlers,
//  and platform launch triggers.
//
//  Depends on: popup-state.js, popup-ui.js (for saveAndNotify,
//  notifyTab), popup-ui.js (for getBrowserDefaultLanguage if needed,
//  though it's in state).
// =========================================================

document.addEventListener('DOMContentLoaded', () => {
    const popup   = window.FLYING_LYRICS.popup;
    const el      = popup.el;
    const storage = window.FLYING_LYRICS.storage;

    // Use helpers exposed by popup namespace
    const notifyTab = popup.notifyTab;
    const saveAndNotify = popup.saveAndNotify;

    // =========================================================
    //  MAIN SETTING LISTENERS
    // =========================================================

    const isFirefox = typeof navigator !== 'undefined' && navigator.userAgent.includes('Firefox');
    const MODE_DESCS = {
        document: 'Clean frosted backdrop with adaptive album art.',
        skin: 'Expressive mini-player themes with custom layouts and effects.',
        video: 'Pure floating lyrics with no window frame.'
    };
    let currentPipMode = 'document';
    let isModeCooldown = false;
    let activeBackgroundMusicTab = null;

    function detectDefaultDocPipSupport() {
        if (!isFirefox) return true;
        const match = typeof navigator !== 'undefined' && navigator.userAgent.match(/Firefox\/(\d+)/);
        const major = match ? parseInt(match[1], 10) : 0;
        return major >= 151;
    }

    let supportsDocPip = detectDefaultDocPipSupport();

    function renderModeSelect(mode) {
        currentPipMode = mode;
        if (el.pipModeDesc) el.pipModeDesc.textContent = MODE_DESCS[mode] || MODE_DESCS.document;
        if (!el.pipModeSelect) return;
        el.pipModeSelect.value = mode;
        el.pipModeSelect.disabled = isModeCooldown || !!activeBackgroundMusicTab;
        const skinOpt = el.pipModeSelect.querySelector('option[value="skin"]');
        if (skinOpt) {
            skinOpt.disabled = !supportsDocPip;
            skinOpt.textContent = !supportsDocPip ? 'Skin (Doc PiP)' : 'Skin';
        }
        el.pipModeSelect.title = !supportsDocPip ? 'Skin mode requires Document PiP (Chromium or Firefox 151+)' : '';
    }

    function updateModeAvailability() {
        if (!el.pipModeSelect) return;

        chrome.tabs.query({ url: ["*://open.spotify.com/*", "*://music.youtube.com/*"] }, (tabs) => {
            const targetTabs = tabs || [];
            if (targetTabs.length === 0) {
                activeBackgroundMusicTab = null;
                supportsDocPip = detectDefaultDocPipSupport();
                if (el.borderlessPipWarning) el.borderlessPipWarning.style.display = 'none';
                renderModeSelect(currentPipMode);
                if (el.btnQuickEnableSkin) el.btnQuickEnableSkin.disabled = !supportsDocPip || isModeCooldown;
                return;
            }

            let checkedCount = 0;
            let activePipTab = null;
            let detectedDocPip = null;

            targetTabs.forEach(tab => {
                if (!tab.id) {
                    checkedCount++;
                    if (checkedCount === targetTabs.length) applyAvailability(activePipTab, detectedDocPip);
                    return;
                }
                chrome.tabs.sendMessage(tab.id, { type: 'IS_PIP_OPEN' }, (response) => {
                    void chrome.runtime.lastError;
                    checkedCount++;
                    if (response && response.isOpen) activePipTab = tab;
                    if (response && typeof response.hasDocPip === 'boolean') {
                        if (tab.active || detectedDocPip === null) detectedDocPip = response.hasDocPip;
                    }
                    if (checkedCount === targetTabs.length) applyAvailability(activePipTab, detectedDocPip);
                });
            });
        });

        function applyAvailability(activePipTab, detectedDocPip) {
            const isBackground = !!(activePipTab && !activePipTab.active);
            activeBackgroundMusicTab = isBackground ? activePipTab : null;
            if (typeof detectedDocPip === 'boolean') {
                supportsDocPip = detectedDocPip;
            }
            if (el.borderlessPipWarning) {
                el.borderlessPipWarning.style.display = isBackground ? 'block' : 'none';
            }
            if (el.btnQuickEnableSkin) {
                el.btnQuickEnableSkin.disabled = !supportsDocPip || isBackground || isModeCooldown;
            }
            renderModeSelect(currentPipMode);
        }
    }

    popup.initPipModeSelector = function (mode) {
        const validModes = ['document', 'skin', 'video'];
        const normalized = validModes.includes(mode) ? mode : 'document';
        const safeMode = (!supportsDocPip && normalized === 'skin') ? 'video' : normalized;
        renderModeSelect(safeMode);
        updateModeAvailability();
        return safeMode;
    };

    popup.switchPipMode = function (nextMode) {
        if (isModeCooldown || activeBackgroundMusicTab || nextMode === currentPipMode) return;
        if (!supportsDocPip && nextMode === 'skin') return;

        isModeCooldown = true;
        renderModeSelect(nextMode);
        if (el.btnQuickEnableSkin) el.btnQuickEnableSkin.disabled = true;
        if (typeof popup.applySkinModeLockState === 'function') {
            popup.applySkinModeLockState(nextMode);
        }
        saveAndNotify({ pipMode: nextMode });

        if (isFirefox && el.borderlessPipHint) {
            el.borderlessPipHint.style.display = 'block';
        }

        let secondsLeft = 3;
        const originalText = 'Window Mode';
        if (el.pipModeLabel) el.pipModeLabel.textContent = `${originalText} (${secondsLeft}s)`;

        const intervalId = setInterval(() => {
            secondsLeft--;
            if (secondsLeft <= 0) {
                clearInterval(intervalId);
                isModeCooldown = false;
                if (el.pipModeLabel) el.pipModeLabel.textContent = originalText;
                updateModeAvailability();
            } else if (el.pipModeLabel) {
                el.pipModeLabel.textContent = `${originalText} (${secondsLeft}s)`;
            }
        }, 1000);
    };

    if (el.pipModeSelect) {
        el.pipModeSelect.addEventListener('change', () => {
            const nextMode = el.pipModeSelect.value;
            if (isModeCooldown || activeBackgroundMusicTab || (!supportsDocPip && nextMode === 'skin')) {
                el.pipModeSelect.value = currentPipMode;
                return;
            }
            if (nextMode && nextMode !== currentPipMode) {
                popup.switchPipMode(nextMode);
            }
        });
    }

    if (el.btnQuickEnableSkin) {
        el.btnQuickEnableSkin.addEventListener('click', () => {
            popup.switchPipMode('skin');
        });
    }

    if (el.borderlessPipWarning) {
        el.borderlessPipWarning.addEventListener('click', () => {
            if (activeBackgroundMusicTab) {
                chrome.tabs.update(activeBackgroundMusicTab.id, { active: true });
                if (activeBackgroundMusicTab.windowId) {
                    chrome.windows.update(activeBackgroundMusicTab.windowId, { focused: true });
                }
            }
        });
    }

    if (el.borderlessPipHint) {
        el.borderlessPipHint.addEventListener('click', () => {
            chrome.tabs.query({ url: ["*://open.spotify.com/*", "*://music.youtube.com/*"] }, (tabs) => {
                const targetTab = tabs?.find(t => t.active) || tabs?.[0];
                if (targetTab?.id) {
                    chrome.tabs.update(targetTab.id, { active: true });
                    if (targetTab.windowId) {
                        chrome.windows.update(targetTab.windowId, { focused: true });
                    }
                }
            });
        });
    }

    if (el.toggleAutolaunch) {
        el.toggleAutolaunch.addEventListener('change', () => {
            saveAndNotify({ autoLaunch: el.toggleAutolaunch.checked });
        });
    }

    // Re-check when visuals tab is clicked
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.dataset.tab === 'visuals') {
                updateModeAvailability();
            }
        });
    });

    if (el.toggleEcoMode) {
        el.toggleEcoMode.addEventListener('change', () => {
            const isEco = el.toggleEcoMode.checked;
            if (el.glowPreview) el.glowPreview.classList.toggle('eco-mode', isEco);
            saveAndNotify({ ecoMode: isEco });
        });
    }

    if (el.toggleFluidScrolling) {
        el.toggleFluidScrolling.addEventListener('change', () => {
            saveAndNotify({ fluidScrolling: el.toggleFluidScrolling.checked });
        });
    }

    if (el.toggleTrans) {
        el.toggleTrans.addEventListener('change', () => {
            saveAndNotify({ showTranslation: el.toggleTrans.checked });
        });
    }

    if (el.toggleCloudSync) {
        el.toggleCloudSync.addEventListener('change', () => {
            const enabled = el.toggleCloudSync.checked;
            const syncKeysList = Array.from(storage.syncKeys);

            if (enabled) {
                // Migrating Local -> Sync
                chrome.storage.local.get(syncKeysList, (localData) => {
                    chrome.storage.sync.set(localData, () => {
                        if (chrome.runtime.lastError) {
                            console.error('[Flying Lyrics] Cloud sync migration failed:', chrome.runtime.lastError);
                            el.toggleCloudSync.checked = false;
                            return;
                        }
                        chrome.storage.local.set({ cloudSyncEnabled: true }, () => {
                            notifyTab(localData);
                        });
                    });
                });
            } else {
                // Migrating Sync -> Local
                chrome.storage.sync.get(syncKeysList, (syncData) => {
                    chrome.storage.local.set({ ...(syncData || {}), cloudSyncEnabled: false }, () => {
                        notifyTab(syncData || {});
                    });
                });
            }
        });
    }

    function updateTelemetryUI(consentEnabled) {
        if (!el.telemetryToggle) return;
        if (consentEnabled) {
            el.telemetryToggle.textContent = "I'm in!";
            el.telemetryToggle.title = "Anonymous Analytics: Opt-out";
        } else {
            el.telemetryToggle.textContent = "I'm out!";
            el.telemetryToggle.title = "Anonymous Analytics: Opt-in";
        }
    }
    popup.updateTelemetryUI = updateTelemetryUI; // expose for init

    if (el.telemetryToggle) {
        el.telemetryToggle.addEventListener('click', (e) => {
            e.preventDefault();
            storage.get({ telemetryConsent: true }, (items) => {
                const newConsent = !items.telemetryConsent;
                storage.set({ telemetryConsent: newConsent }, () => {
                    updateTelemetryUI(newConsent);
                });
            });
        });
    }

    if (el.langSelect) {
        el.langSelect.addEventListener('change', () => {
            if (el.langSelect.value === 'request_language') {
                // Open the Google Form and reset to the previously selected language
                chrome.tabs.create({ url: 'https://forms.gle/qdyBFtmeomtGBroXA' });
                // Revert to the first real language option so the select doesn't stay on the meta-option
                storage.get({ translationLang: popup.getBrowserDefaultLanguage() }, (items) => {
                    el.langSelect.value = items.translationLang;
                });
                return;
            }
            saveAndNotify({ translationLang: el.langSelect.value });
        });
    }

    // =========================================================
    //  MUSIC PLAYER SHORTCUTS
    // =========================================================
    function switchToOrOpenTab(urlPatterns, defaultUrl) {
        if (typeof chrome === 'undefined' || !chrome.tabs) {
            window.open(defaultUrl, '_blank');
            return;
        }

        chrome.tabs.query({}, (tabs) => {
            if (!tabs) {
                chrome.tabs.create({ url: defaultUrl });
                return;
            }

            // Find tabs matching any of our urlPatterns
            const matchedTabs = tabs.filter(tab => {
                if (!tab.url) return false;
                const urlLower = tab.url.toLowerCase();
                return urlPatterns.some(pattern => urlLower.includes(pattern.toLowerCase()));
            });

            if (matchedTabs.length > 0) {
                // Priority: 1) Audible tab, 2) Active tab, 3) First matched tab
                const targetTab = matchedTabs.find(tab => tab.audible) ||
                                  matchedTabs.find(tab => tab.active) ||
                                  matchedTabs[0];

                // Activate the tab
                chrome.tabs.update(targetTab.id, { active: true }, () => {
                    // Focus the window containing the tab
                    if (targetTab.windowId) {
                        chrome.windows.update(targetTab.windowId, { focused: true });
                    }
                });
            } else {
                // No open tab, create a new one
                chrome.tabs.create({ url: defaultUrl });
            }
        });
    }

    if (el.btnLaunchSpotify) {
        el.btnLaunchSpotify.addEventListener('click', () => {
            switchToOrOpenTab(['open.spotify.com'], 'https://open.spotify.com/');
        });
    }

    if (el.btnLaunchYtm) {
        el.btnLaunchYtm.addEventListener('click', () => {
            switchToOrOpenTab(['music.youtube.com'], 'https://music.youtube.com/');
        });
    }
});
