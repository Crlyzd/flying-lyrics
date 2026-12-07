// src/popup/js/popup-tour.js

(() => {
    const popup = window.FLYING_LYRICS.popup = window.FLYING_LYRICS.popup || {};
    const storage = window.FLYING_LYRICS.storage;

    const tourSteps = popup.tourSteps || [];

    let currentStepIdx = 0;
    let overlayEl = null;
    let bubbleEl = null;
    let cooldownTimer = null;
    let canSkip = false;

    popup.startTour = function (startStep = 0) {
        // Validate starting step
        const validStartStep = (typeof startStep === 'number' && startStep >= 0 && startStep < tourSteps.length)
            ? Math.floor(startStep)
            : 0;
        currentStepIdx = validStartStep;
        
        // Force Galaxy Mode OFF when starting at or before the Galaxy Mode step
        const galaxyStepIdx = tourSteps.findIndex(s => s.element === '#galaxy-mode-toggle-card');
        if (galaxyStepIdx !== -1 && currentStepIdx <= galaxyStepIdx) {
            if (typeof popup.saveAndNotify === 'function') {
                popup.saveAndNotify({ galaxyMode: false });
            }
            const el = popup.el;
            if (el && el.toggleGalaxyMode) {
                el.toggleGalaxyMode.checked = false;
            }
            if (typeof popup.applyGalaxyModeState === 'function') {
                popup.applyGalaxyModeState(false);
            }
        }

        // Programmatically collapse all accordion groups when starting the tour
        document.querySelectorAll('.collapsible-group').forEach(group => {
            group.classList.add('collapsed');
            const header = group.querySelector('.collapsible-header');
            if (header) {
                header.setAttribute('aria-expanded', 'false');
            }
            if (group.id) {
                const storageKey = `collapsed_${group.id}`;
                storage.set({ [storageKey]: true });
            }
        });

        // Check if user is allowed to skip (installed >= 2 months / 60 days ago)
        storage.get({ firstInstalledAt: 0 }, (items) => {
            const installedAt = items.firstInstalledAt || 0;
            const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
            canSkip = installedAt > 0 && (Date.now() - installedAt >= sixtyDaysMs);
            
            createTourElements();
            showStep(currentStepIdx);
        });
    };

    function createTourElements() {
        if (document.getElementById('tour-overlay')) return;

        overlayEl = document.createElement('div');
        overlayEl.id = 'tour-overlay';
        overlayEl.className = 'tour-overlay';
        document.body.appendChild(overlayEl);

        bubbleEl = document.createElement('div');
        bubbleEl.id = 'tour-bubble';
        bubbleEl.className = 'tour-bubble';
        
        bubbleEl.innerHTML = `
            <div class="tour-bubble-header">
                <span class="tour-bubble-title" id="tour-title"></span>
            </div>
            <div class="tour-bubble-body" id="tour-desc"></div>
            <div class="tour-bubble-footer">
                <button class="tour-btn tour-btn-skip" id="tour-skip">Skip</button>
                <div class="tour-step-dots" id="tour-dots"></div>
                <div class="tour-nav-group">
                    <button class="tour-btn tour-btn-prev" id="tour-prev" style="visibility: hidden;">Prev</button>
                    <button class="tour-btn tour-btn-next disabled" id="tour-next" disabled>Next</button>
                </div>
            </div>
        `;
        document.body.appendChild(bubbleEl);

        // Bind event listeners
        document.getElementById('tour-skip').addEventListener('click', endTour);
        document.getElementById('tour-prev').addEventListener('click', handlePrev);
        document.getElementById('tour-next').addEventListener('click', handleNext);
    }

    function clearTourHighlights() {
        document.querySelectorAll('.tour-highlight').forEach(el => {
            el.classList.remove('tour-highlight');
        });
        document.querySelectorAll('.tour-unblur').forEach(el => {
            el.classList.remove('tour-unblur');
        });
    }

    function resolveTargetElement(selector) {
        let targetEl = document.querySelector(selector);
        if (targetEl && (selector.startsWith('#toggle-') || selector.includes('toggle'))) {
            const parentGroup = targetEl.closest('.control-group');
            if (parentGroup) targetEl = parentGroup;
        }
        return targetEl;
    }

    function scrollTargetIntoView(targetEl, selector) {
        const tabContent = document.querySelector('.tab-content');
        const isTopTarget = selector === '#search-query' ||
                            selector === '#pip-mode-group' ||
                            selector === '#toggle-eco-mode';
        const isBottomSetting = selector === '#toggle-translation' ||
                                selector === '#lang-select' ||
                                selector === '.global-offset-row';

        if (tabContent && isTopTarget) {
            tabContent.scrollTop = 0;
        } else if (tabContent && isBottomSetting) {
            tabContent.scrollTop = tabContent.scrollHeight;
        } else {
            targetEl.scrollIntoView({ block: 'center', behavior: 'auto' });
        }
    }

    function updateOverlayCutout(rect) {
        if (!overlayEl) return;
        const pad = 4;
        const cLeft = Math.max(0, rect.left - pad);
        const cTop = Math.max(0, rect.top - pad);
        const cRight = Math.min(window.innerWidth, rect.right + pad);
        const cBottom = Math.min(window.innerHeight, rect.bottom + pad);

        overlayEl.style.clipPath = `polygon(
            0% 0%,
            0% 100%,
            ${cLeft}px 100%,
            ${cLeft}px ${cTop}px,
            ${cRight}px ${cTop}px,
            ${cRight}px ${cBottom}px,
            ${cLeft}px ${cBottom}px,
            ${cLeft}px 100%,
            100% 100%,
            100% 0%
        )`;
    }

    function updateBubbleContent(step, idx) {
        document.getElementById('tour-title').textContent = step.title;
        const tourDescEl = document.getElementById('tour-desc');
        if (tourDescEl) {
            const parsed = new DOMParser().parseFromString(`<body>${step.desc}</body>`, 'text/html');
            tourDescEl.replaceChildren(...parsed.body.childNodes);
        }

        const skipBtn = document.getElementById('tour-skip');
        if (skipBtn) {
            skipBtn.style.display = canSkip ? 'inline-block' : 'none';
        }

        const dotsContainer = document.getElementById('tour-dots');
        dotsContainer.replaceChildren();
        tourSteps.forEach((_, i) => {
            const dot = document.createElement('span');
            dot.className = `tour-dot ${i === idx ? 'active' : ''}`;
            dotsContainer.appendChild(dot);
        });

        const prevBtn = document.getElementById('tour-prev');
        if (prevBtn) {
            prevBtn.style.visibility = idx === 0 ? 'hidden' : 'visible';
        }

        const nextBtn = document.getElementById('tour-next');
        nextBtn.textContent = idx === tourSteps.length - 1 ? 'Finish' : 'Next';
        nextBtn.disabled = true;
        nextBtn.classList.add('disabled');

        if (cooldownTimer) clearTimeout(cooldownTimer);
        cooldownTimer = setTimeout(() => {
            nextBtn.disabled = false;
            nextBtn.classList.remove('disabled');
        }, 2000);
    }

    function positionBubble(rect) {
        const bubbleWidth = 280;
        let left = rect.left + (rect.width - bubbleWidth) / 2;
        left = Math.max(8, Math.min(window.innerWidth - bubbleWidth - 8, left));

        bubbleEl.style.left = `${left}px`;
        bubbleEl.className = 'tour-bubble';

        const bubbleHeight = bubbleEl.offsetHeight || 135;
        const spaceBelow = window.innerHeight - rect.bottom - 14;
        const spaceAbove = rect.top - 14;
        const placeBelow = bubbleHeight <= spaceBelow ||
                           (bubbleHeight > spaceAbove && spaceBelow >= spaceAbove);

        let top = placeBelow ? rect.bottom + 14 : rect.top - bubbleHeight - 14;
        const arrowClass = placeBelow ? 'arrow-top' : 'arrow-bottom';
        top = Math.max(8, Math.min(window.innerHeight - bubbleHeight - 8, top));

        const arrowLeft = Math.max(16, Math.min(bubbleWidth - 16, Math.round(rect.left + rect.width / 2 - left)));
        bubbleEl.style.setProperty('--tour-arrow-left', `${arrowLeft}px`);
        bubbleEl.style.top = `${top}px`;
        bubbleEl.className = `tour-bubble ${arrowClass}`;
        bubbleEl.style.opacity = '1';
    }

    function renderStep(idx) {
        const step = tourSteps[idx];
        const targetEl = resolveTargetElement(step.element);

        if (!targetEl) {
            if (idx + 1 < tourSteps.length) {
                currentStepIdx++;
                showStep(currentStepIdx);
            } else {
                endTour();
            }
            return;
        }

        scrollTargetIntoView(targetEl, step.element);
        targetEl.classList.add('tour-highlight');
        const disabledAncestor = targetEl.closest('.controls-disabled');
        if (disabledAncestor) {
            disabledAncestor.classList.add('tour-unblur');
        }

        const rect = targetEl.getBoundingClientRect();
        updateOverlayCutout(rect);
        updateBubbleContent(step, idx);
        positionBubble(rect);
    }

    function showStep(idx) {
        storage.set({ onboardingTourStep: idx });
        clearTourHighlights();

        const step = tourSteps[idx];
        if (step.tab && typeof popup.switchTab === 'function') {
            popup.switchTab(step.tab, { persist: false });
        }
        if (step.subTab && typeof popup.selectVisualSubTab === 'function') {
            popup.selectVisualSubTab(step.subTab, { persist: false });
        }

        setTimeout(() => renderStep(idx), 120);
    }

    function handleNext() {
        const nextBtn = document.getElementById('tour-next');
        if (nextBtn.disabled) return; // Prevent clicking during cooldown

        if (currentStepIdx + 1 < tourSteps.length) {
            currentStepIdx++;
            showStep(currentStepIdx);
        } else {
            endTour();
        }
    }

    function handlePrev() {
        if (currentStepIdx > 0) {
            currentStepIdx--;
            showStep(currentStepIdx);
        }
    }

    function handlePopupDismissal() {
        if (overlayEl || document.getElementById('tour-overlay')) {
            storage.set({ onboardingTourStep: currentStepIdx });
        }
    }

    window.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            handlePopupDismissal();
        }
    });
    window.addEventListener('pagehide', handlePopupDismissal);

    function endTour() {
        if (cooldownTimer) clearTimeout(cooldownTimer);
        
        // Remove DOM nodes
        if (overlayEl) {
            overlayEl.remove();
            overlayEl = null;
        }
        if (bubbleEl) {
            bubbleEl.remove();
            bubbleEl = null;
        }

        // Clean highlight classes
        clearTourHighlights();

        // Set local storage flags so the tour does not auto-trigger on future openings
        storage.set({ needsOnboardingTour: false, onboardingTourStep: 0 });
    }
})();
