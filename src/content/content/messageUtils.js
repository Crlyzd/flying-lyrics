(() => {
    const fl = window.FLYING_LYRICS;
    if (!fl) return;

    // ─────────────────────────────────────────────────────────────────────────────
    //  FLYING LYRICS — RUNTIME MESSAGE PASSING UTILITIES (content script context)
    // ─────────────────────────────────────────────────────────────────────────────

    const RETRY_DELAY_MS = 250;

    function isTransientWakeError(errMsg) {
        if (!errMsg || errMsg.includes('Extension context invalidated')) return false;
        return errMsg.includes('Could not establish connection')
            || errMsg.includes('Receiving end does not exist');
    }

    function sendSingleAttempt(message) {
        return new Promise((resolve) => {
            try {
                chrome.runtime.sendMessage(message, (response) => {
                    const err = chrome.runtime.lastError;
                    resolve({
                        response,
                        errorMsg: err ? (err.message || String(err)) : null
                    });
                });
            } catch (err) {
                resolve({
                    response: null,
                    errorMsg: err?.message || String(err),
                    threw: true
                });
            }
        });
    }

    async function sendWithWakeRetry(message, totalTimeoutMs, fallbackResponse, state) {
        const startedAt = Date.now();
        const first = await sendSingleAttempt(message);
        if (state.expired) return fallbackResponse;
        if (!first.errorMsg) return first.response ?? fallbackResponse;

        const msgType = message?.type || 'unknown';
        console.warn(`[Flying Lyrics] sendMessage(${msgType}) error:`, first.errorMsg);

        const remainingMs = totalTimeoutMs - (Date.now() - startedAt);
        if (first.threw || !isTransientWakeError(first.errorMsg) || remainingMs <= RETRY_DELAY_MS + 100) {
            return fallbackResponse;
        }

        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
        if (state.expired) return fallbackResponse;

        const second = await sendSingleAttempt(message);
        if (second.errorMsg) {
            console.warn(`[Flying Lyrics] sendMessage(${msgType}) retry error:`, second.errorMsg);
            return fallbackResponse;
        }
        return second.response ?? fallbackResponse;
    }

    /**
     * Sends a one-way runtime message safely without throwing or leaving
     * unhandled rejections across disconnected/reloading extension contexts.
     *
     * @param {Object} message - chrome.runtime message object ({ type, payload }).
     */
    fl.sendFireAndForget = function (message) {
        try {
            if (!chrome?.runtime?.sendMessage) return;
            const res = chrome.runtime.sendMessage(message);
            if (res && typeof res.catch === 'function') {
                res.catch(() => {});
            }
        } catch (_) {}
    };

    /**
     * Dispatches a runtime message to background with a client-side hard timeout guard.
     * Logs chrome.runtime.lastError and performs one quick wake-up retry on transient
     * Firefox Event Page / MV3 port connection drops.
     *
     * @param {Object} message - chrome.runtime message object ({ type, payload }).
     * @param {number} [totalTimeoutMs=10000] - Hard client-side timeout in milliseconds.
     * @param {*} [fallbackResponse=null] - Fallback value returned on timeout or error.
     * @returns {Promise<*>} Resolves with background response or fallbackResponse.
     */
    fl.sendMessageWithTimeout = function (message, totalTimeoutMs = 10000, fallbackResponse = null) {
        return new Promise((resolve) => {
            const state = { expired: false };
            const timer = setTimeout(() => {
                state.expired = true;
                resolve(fallbackResponse);
            }, totalTimeoutMs);

            sendWithWakeRetry(message, totalTimeoutMs, fallbackResponse, state)
                .then((res) => {
                    clearTimeout(timer);
                    if (!state.expired) {
                        state.expired = true;
                        resolve(res);
                    }
                })
                .catch((err) => {
                    console.warn(`[Flying Lyrics] sendMessage(${message?.type || 'unknown'}) unexpected rejection:`, err);
                    clearTimeout(timer);
                    if (!state.expired) {
                        state.expired = true;
                        resolve(fallbackResponse);
                    }
                });
        });
    };

})();
