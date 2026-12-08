// =========================================================
//  popup-ui.js
//  Tab navigation, version tag, language dropdown, and
//  the snoozable Review Toast event system.
//
//  Depends on: popup-state.js (window.FLYING_LYRICS.popup)
//  Must be loaded after popup-state.js.
// =========================================================

document.addEventListener('DOMContentLoaded', () => {
    const popup  = window.FLYING_LYRICS.popup;
    // el is set by popup-state.js's own DOMContentLoaded listener.
    // Both listeners fire in load order, so el is guaranteed populated here.
    const el     = popup.el;
    const storage = window.FLYING_LYRICS.storage;

    // =========================================================
    //  LANGUAGE DROPDOWN POPULATION
    // =========================================================
    popup.LANGUAGES.forEach(lang => {
        const option = document.createElement('option');
        option.value = lang.code;
        option.textContent = lang.name;
        el.langSelect.appendChild(option);
    });

    // "Request a language" as the last option in the dropdown
    const requestLangOption = document.createElement('option');
    requestLangOption.value = 'request_language';
    requestLangOption.textContent = '+ Request a language...';
    el.langSelect.appendChild(requestLangOption);

    // =========================================================
    //  DYNAMIC VERSION DISPLAY
    // =========================================================
    if (el.appVersion) {
        const manifest = chrome.runtime.getManifest();
        el.appVersion.textContent = `v${manifest.version}`;
    }

    // =========================================================
    //  REVIEW TOAST — open-count tracking & toast visibility
    // =========================================================

    /** Returns the emotional feedback text corresponding to a rating and state. */
    function getRatingEmotionText(rating, state = 'rated') {
        const num = Math.max(1, Math.min(5, Number(rating) || 5));
        const emotions = popup.RATING_EMOTIONS || {
            1: { hover: 'Heartbroken...', rated: 'Ouch... so sorry!' },
            2: { hover: 'So sad...',      rated: "We'll try harder..." },
            3: { hover: "It's okay...",   rated: "We'll do better!" },
            4: { hover: 'Great to hear!', rated: 'Thanks a lot!' },
            5: { hover: 'Loved it!',      rated: "You're awesome!" }
        };
        return emotions[num]?.[state] || (state === 'rated' ? 'Thanks!' : 'Rate us!');
    }

    /** Updates the rating mascot SVG expression safely. */
    function updateRatingMascot(stateKey, animate = true) {
        popup.renderRatingMascot?.(el.ratingMascot, stateKey, animate);
    }

    /** Marks the UI to show the user has already reviewed. */
    function markAsRated(rating, animate = false) {
        const num = Math.max(1, Math.min(5, Number(rating) || 5));
        if (el.footerStarStrip) {
            el.footerStarStrip.classList.add('rated');
            el.footerStarStrip.dataset.rating = num;
        }
        if (el.starLabel) el.starLabel.textContent = getRatingEmotionText(num, 'rated');
        updateRatingMascot(String(num), animate);
    }

    /**
     * Handles explicit rating from the footer star rating strip.
     * - Ratings <= 3: saves local rating state, displays apologetic text, suppresses store URL, and DOES NOT block toast.
     * - Ratings >= 4: saves local rating state, marks hasReviewed: true, displays happy text, and opens store review tab.
     */
    function handleStarRating(rating) {
        const num = Math.max(1, Math.min(5, Number(rating) || 5));
        const isHighRating = num > 3;

        if (isHighRating) {
            storage.set({ hasReviewed: true, reviewRating: num, reviewToastPending: false });
        } else {
            storage.set({ reviewRating: num });
        }

        markAsRated(num, true);

        if (el.reviewToast) {
            el.reviewToast.classList.remove('review-toast--visible');
        }

        if (isHighRating) {
            chrome.tabs.create({ url: popup.getReviewUrl() });
        }
    }

    /** Shows the review toast and persists a re-show flag. */
    function showReviewToast() {
        el.reviewToast.classList.add('review-toast--visible');
        // Persist a flag so the toast re-appears if the popup is closed without acting on it
        storage.set({ reviewToastPending: true });
    }

    updateRatingMascot('idle', false);

    // Track popup opens; determine whether to show the toast on this open.
    storage.get(
        { popupOpenCount: 0, hasReviewed: false, reviewRating: null, snoozeUntilCount: 0,
          firstInstalledAt: 0, helpClickCount: 0, milestone7DayShown: false, reviewToastPending: false,
          reviewToastBaseTime: 0 },
        (data) => {
            const newCount = data.popupOpenCount + 1;
            storage.set({ popupOpenCount: newCount });

            // Record first install timestamp on the very first popup open
            if (!data.firstInstalledAt) {
                storage.set({ firstInstalledAt: Date.now() });
            }

            // Also record the review toast base time if not set yet
            if (!data.reviewToastBaseTime) {
                storage.set({ reviewToastBaseTime: data.firstInstalledAt || Date.now() });
            }

            // Restore footer star state if previously rated via footer stars
            if (data.reviewRating) {
                markAsRated(data.reviewRating);
            }

            // If user previously completed a positive review or clicked toast, permanently suppress toast
            if (data.hasReviewed) {
                return;
            }

            // installedAt hoisted here so the help-button logic below always has it in scope.
            const installedAt = data.firstInstalledAt || Date.now();
            const reviewToastBaseTime = data.reviewToastBaseTime || installedAt;

            // --- Pending flag: toast was shown but popup closed before user acted on it ---
            // Re-surface immediately on next open until explicitly dismissed via ✕ or snooze.
            if (data.reviewToastPending) {
                showReviewToast();
            } else {
                // --- Trigger 1: Count thresholds (5th and 20th open) ---
                const isCountThreshold = (newCount === 5 || newCount === 20);

                // --- Trigger 2: Snooze expiry (user clicked "Later" before) ---
                const isSnoozedThresholdReached =
                    data.snoozeUntilCount > 0 && newCount >= data.snoozeUntilCount;

                // --- Trigger 3: 7-day milestone (fires only once, guarded by stored flag) ---
                const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
                const is7DayMilestone =
                    !data.milestone7DayShown &&     // guard: only fire once
                    newCount > 3 &&                 // at least 3 opens (not a brand-new user)
                    (Date.now() - reviewToastBaseTime) >= sevenDaysMs;

                if (isCountThreshold || isSnoozedThresholdReached || is7DayMilestone) {
                    if (is7DayMilestone) {
                        storage.set({ milestone7DayShown: true });
                    }
                    showReviewToast();
                }
            }

            // --- Help button: show within first 3 days if opened >= 10 times and clicked < 10 times ---
            const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
            const withinThreeDays = (Date.now() - installedAt) <= threeDaysMs;
            const tooManyOpens    = newCount >= 10;
            const clickedTooMuch  = (data.helpClickCount || 0) >= 10;
            // Help button: show/hide via .hidden class (initial state set by HTML class)
            if (el.btnOpenHelp) {
                el.btnOpenHelp.classList.toggle('hidden', !(withinThreeDays && tooManyOpens && !clickedTooMuch));
            }
        }
    );

    // Clicking the toast text → open the store review page directly (does NOT touch or affect footer stars)
    el.reviewToastText.addEventListener('click', () => {
        storage.set({ hasReviewed: true, reviewToastPending: false });
        el.reviewToast.classList.remove('review-toast--visible');
        chrome.tabs.create({ url: popup.getReviewUrl() });
    });

    // "Later" snooze → resurface after 10 more popup opens
    el.snoozeToastBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        storage.get({ popupOpenCount: 0 }, ({ popupOpenCount }) => {
            storage.set({ snoozeUntilCount: popupOpenCount + 10, reviewToastPending: false });
        });
        el.reviewToast.classList.remove('review-toast--visible');
    });

    // ✕ dismiss — clear the pending flag so the toast doesn't re-appear next open
    el.closeToastBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        storage.set({ reviewToastPending: false });
        el.reviewToast.classList.remove('review-toast--visible');
    });

    // Footer star strip → record exact rating, preview dynamic emotional text on hover, and open review
    if (el.footerStarStrip) {
        const stars = el.footerStarStrip.querySelectorAll('span');
        stars.forEach((star, index) => {
            const starScore = index + 1;

            // Hover preview: dynamically show sad/happy text and mascot according to hovered star count
            star.addEventListener('mouseenter', () => {
                if (el.starLabel) {
                    el.starLabel.textContent = getRatingEmotionText(starScore, 'hover');
                }
                updateRatingMascot(String(starScore), true);
            });

            // Click: handle rating, sentiment gating, and feedback text
            star.addEventListener('click', (e) => {
                e.stopPropagation();
                handleStarRating(starScore);
            });
        });

        // Mouse leaves strip: restore rated text/mascot or default prompt synchronously
        el.footerStarStrip.addEventListener('mouseleave', () => {
            if (el.footerStarStrip.classList.contains('rated')) {
                const ratedScore = parseInt(el.footerStarStrip.dataset.rating, 10) || 5;
                if (el.starLabel) el.starLabel.textContent = getRatingEmotionText(ratedScore, 'rated');
                updateRatingMascot(String(ratedScore), false);
            } else {
                if (el.starLabel) el.starLabel.textContent = 'Rate us!';
                updateRatingMascot('idle', false);
            }
        });
    }

    // Help button → open welcome/tutorial page in a new tab
    if (el.btnOpenHelp) {
        el.btnOpenHelp.addEventListener('click', () => {
            storage.get({ helpClickCount: 0 }, (res) => {
                const newClickCount = (res.helpClickCount || 0) + 1;
                storage.set({ helpClickCount: newClickCount });
                // If it reaches 10, hide it immediately via class
                if (newClickCount >= 10) {
                    el.btnOpenHelp.classList.add('hidden');
                }
            });
            chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/welcome.html') });
        });
    }

    // =========================================================
    //  TAB NAVIGATION
    // =========================================================

    /**
     * Activates the given tab pane and marks the corresponding
     * tab button as active. All other tabs are deactivated.
     * @param {string} tabId  The data-tab value (e.g. "lyrics", "visuals")
     */
    function switchTab(tabId, options = {}) {
        const { persist = true } = options;
        const tabBtns = Array.from(document.querySelectorAll('.tab-btn'));
        const targetBtn = tabBtns.find(btn => btn.dataset.tab === tabId);
        const targetPane = tabId ? document.getElementById(`tab-${tabId}`) : null;
        const resolvedTab = (targetBtn && targetPane) ? tabId : 'lyrics';

        tabBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === resolvedTab);
        });
        document.querySelectorAll('.tab-pane').forEach(pane => {
            pane.classList.toggle('active', pane.id === `tab-${resolvedTab}`);
        });

        if (persist) {
            if (popup.state) popup.state.pendingTab = null;
            if (resolvedTab === tabId) {
                storage.set({ lastPopupTab: resolvedTab });
            }
        }

        if (resolvedTab === 'visuals' && el.subTabSkinsPane?.classList.contains('active')) {
            popup.ensureCommunitySkinsLoaded?.();
        }
    }
    popup.switchTab = switchTab;

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            switchTab(btn.dataset.tab);
        });
    });

    // =========================================================
    //  STORAGE CHANGE LISTENER
    //  Listens for live changes pushed from the content script
    //  so the popup UI stays in sync without requiring a reload.
    // =========================================================
    chrome.storage.onChanged.addListener((changes, namespace) => {
        // Sync translation toggle if changed externally
        if ((namespace === 'local' || namespace === 'sync') && changes.showTranslation) {
            if (el.toggleTrans) el.toggleTrans.checked = changes.showTranslation.newValue;
        }
        // Sync ecoMode toggle and preview if changed externally
        if ((namespace === 'local' || namespace === 'sync') && changes.ecoMode) {
            if (el.toggleEcoMode) el.toggleEcoMode.checked = changes.ecoMode.newValue;
            if (el.glowPreview) el.glowPreview.classList.toggle('eco-mode', !!changes.ecoMode.newValue);
        }
        // Sync fluid scrolling toggle if changed externally
        if ((namespace === 'local' || namespace === 'sync') && changes.fluidScrolling) {
            if (el.toggleFluidScrolling) el.toggleFluidScrolling.checked = !!changes.fluidScrolling.newValue;
        }
        // Sync auto-launch toggle if changed externally
        if ((namespace === 'local' || namespace === 'sync') && changes.autoLaunch) {
            if (el.toggleAutolaunch) el.toggleAutolaunch.checked = !!changes.autoLaunch.newValue;
        }
        // Sync translation language if changed externally
        if ((namespace === 'local' || namespace === 'sync') && changes.translationLang) {
            if (el.langSelect) el.langSelect.value = changes.translationLang.newValue;
        }
        // Sync cloudSyncEnabled toggle if changed externally
        if (namespace === 'local' && changes.cloudSyncEnabled) {
            if (el.toggleCloudSync) el.toggleCloudSync.checked = !!changes.cloudSyncEnabled.newValue;
        }
        // Live-update the glow preview color when content script extracts a new palette.
        // currentVibrantColor is written to chrome.storage.local by extractPalette() on every
        // album art change, so this fires without any polling.
        if (namespace === 'local' && changes.currentVibrantColor) {
            if (el.glowPreview) el.glowPreview.style.setProperty('--glow-color', changes.currentVibrantColor.newValue);
        }
    });

    // =========================================================
    //  TIKTOK-STYLE FLOATING HEART SPROUT INTERACTION
    // =========================================================
    const heartEl = document.querySelector('.red-heart');
    if (heartEl) {
        const heartColors = ['#ff2d55', '#ff3b30', '#ff69b4', '#af52de', '#ff9500', '#00f2fe', '#ffd700'];
        heartEl.title = 'Spam me with love! ❤';
        heartEl.addEventListener('click', () => {
            heartEl.style.transform = 'scale(1.4)';
            setTimeout(() => { heartEl.style.transform = ''; }, 150);

            const rect = heartEl.getBoundingClientRect();
            const count = 1 + Math.floor(Math.random() * 2);
            for (let i = 0; i < count; i++) {
                const sprout = document.createElement('span');
                sprout.className = 'floating-heart';
                sprout.innerHTML = '<svg viewBox="0 0 24 24" class="sprout-heart-svg" fill="currentColor"><path d="M12.001 4.529c2.349-2.109 5.979-2.039 8.242.228 2.262 2.268 2.34 5.88.236 8.236l-8.48 8.492-8.478-8.492c-2.104-2.356-2.025-5.974.236-8.236 2.265-2.264 5.888-2.34 8.244-.228z"/></svg>';
                const color = heartColors[Math.floor(Math.random() * heartColors.length)];
                const drift = `${Math.random() * 60 - 30}px`;
                const rotMid = `${Math.random() * 30 - 15}deg`;
                const rotEnd = `${Math.random() * 50 - 25}deg`;
                const size = `${13 + Math.floor(Math.random() * 9)}px`;

                sprout.style.color = color;
                sprout.style.width = size;
                sprout.style.height = size;
                sprout.style.left = `${rect.left + rect.width / 2 + (Math.random() * 10 - 5)}px`;
                sprout.style.top = `${rect.top + (Math.random() * 6 - 3)}px`;
                sprout.style.setProperty('--drift-x', drift);
                sprout.style.setProperty('--rot-mid', rotMid);
                sprout.style.setProperty('--rot-end', rotEnd);

                document.body.appendChild(sprout);
                sprout.addEventListener('animationend', () => sprout.remove());
            }
        });
    }

});
