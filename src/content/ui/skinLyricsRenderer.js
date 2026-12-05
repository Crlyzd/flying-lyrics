(() => {
    const fl = window.FLYING_LYRICS;

    let renderedSnapshot = [];
    let lastIsWaitingState = null;
    let lastActiveIndex = -1;

    function formatRomajiText(line, isWaitingState) {
        return isWaitingState ? '' : (line?.romaji || '');
    }

    function formatTransText(line, isWaitingState) {
        return (!isWaitingState && fl.showTranslation && line?.translation)
            ? `(${line.translation})`
            : '';
    }

    function hasStructureChanged(listEl, lines, isWaitingState) {
        if (isWaitingState !== lastIsWaitingState) return true;
        if (lines.length !== renderedSnapshot.length) return true;
        if (listEl.children.length !== lines.length) return true;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const prev = renderedSnapshot[i];
            if ((line?.text || '') !== prev.text) return true;
            if (Boolean(line?.isWaitingQuote) !== prev.isWaitingQuote) return true;
        }
        return false;
    }

    function captureSnapshot(lines, isWaitingState) {
        const snapshot = new Array(lines.length);
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            snapshot[i] = {
                text: line?.text || '',
                romaji: formatRomajiText(line, isWaitingState),
                translation: formatTransText(line, isWaitingState),
                isWaitingQuote: Boolean(line?.isWaitingQuote)
            };
        }
        return snapshot;
    }

    function buildLineNode(doc, line, idx, isWaitingState) {
        const row = doc.createElement('div');
        row.className = line.isWaitingQuote
            ? 'fl-lyric-line is-future is-waiting-quote'
            : 'fl-lyric-line is-future';
        row.dataset.index = String(idx);

        const romajiEl = doc.createElement('div');
        romajiEl.className = 'fl-lyric-romaji';
        romajiEl.textContent = formatRomajiText(line, isWaitingState);

        const textEl = doc.createElement('div');
        textEl.className = 'fl-lyric-text';
        textEl.textContent = line.text || '';

        const transEl = doc.createElement('div');
        transEl.className = 'fl-lyric-trans';
        transEl.textContent = formatTransText(line, isWaitingState);

        row.append(romajiEl, textEl, transEl);
        return row;
    }

    function syncRowSublayer(row, childIdx, expectedClass, nextValue) {
        const child = row?.children?.[childIdx];
        if (!child || !child.classList.contains(expectedClass)) return;
        child.textContent = nextValue;
    }

    function patchLineEnrichments(listEl, lines, isWaitingState, safeIdx) {
        let shouldRecenter = false;
        const children = listEl.children;

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const prev = renderedSnapshot[i];
            const row = children[i];
            const nextRomaji = formatRomajiText(line, isWaitingState);
            const nextTrans = formatTransText(line, isWaitingState);

            if (nextRomaji !== prev.romaji) {
                syncRowSublayer(row, 0, 'fl-lyric-romaji', nextRomaji);
                prev.romaji = nextRomaji;
                if (i <= safeIdx) shouldRecenter = true;
            }
            if (nextTrans !== prev.translation) {
                syncRowSublayer(row, 2, 'fl-lyric-trans', nextTrans);
                prev.translation = nextTrans;
                if (i <= safeIdx) shouldRecenter = true;
            }
        }

        return shouldRecenter;
    }

    function updateActiveClasses(listEl, activeIdx) {
        const children = listEl.children;
        for (let i = 0; i < children.length; i++) {
            const node = children[i];
            node.classList.toggle('is-past', i < activeIdx);
            node.classList.toggle('is-active', i === activeIdx);
            node.classList.toggle('is-future', i > activeIdx);
        }
    }

    function scrollActiveLine(viewport, activeNode) {
        if (!viewport || !activeNode) return;
        const targetTop = activeNode.offsetTop - (viewport.clientHeight / 2) + (activeNode.offsetHeight / 2);
        viewport.scrollTo({ top: Math.max(0, targetTop) });
    }

    fl.resetSkinLyricsCache = function () {
        renderedSnapshot = [];
        lastIsWaitingState = null;
        lastActiveIndex = -1;
    };

    /**
     * Renders read-only semantic DOM lyrics for Skin Mode.
     * Rebuilds only on structural line changes and patches romaji/translation
     * enrichments in place to ensure zero unnecessary DOM churn.
     *
     * @param {number} activeIdx
     * @param {boolean} isWaitingState
     * @param {boolean} [forceRebuild]
     */
    fl.renderSkinLyrics = function (activeIdx, isWaitingState, forceRebuild = false) {
        if (!fl.pipWin || fl.pipWin.closed || fl.activePipType !== 'skin') return;
        const doc = fl.pipWin.document;
        const listEl = fl._els?.skinLyricsList || doc.getElementById('skin-lyrics-list');
        const viewport = fl._els?.skinLyricsViewport || doc.getElementById('skin-lyrics-viewport');
        if (!listEl) return;

        const waitingQuote = isWaitingState && typeof fl.getWaitingStateQuote === 'function'
            ? fl.getWaitingStateQuote().text
            : 'Waiting for music...';
        const lines = isWaitingState
            ? [{ time: 0, text: waitingQuote, romaji: '', translation: '', isWaitingQuote: true }]
            : (fl.lyricLines || []);
        const safeIdx = isWaitingState ? 0 : Math.max(0, Math.min(lines.length - 1, activeIdx));
        const needsRebuild = forceRebuild || hasStructureChanged(listEl, lines, isWaitingState);

        if (needsRebuild) {
            const frag = doc.createDocumentFragment();
            for (let i = 0; i < lines.length; i++) {
                frag.appendChild(buildLineNode(doc, lines[i], i, isWaitingState));
            }
            listEl.replaceChildren(frag);
            renderedSnapshot = captureSnapshot(lines, isWaitingState);
            lastIsWaitingState = isWaitingState;
            lastActiveIndex = -1;
        } else if (patchLineEnrichments(listEl, lines, isWaitingState, safeIdx) && safeIdx === lastActiveIndex) {
            scrollActiveLine(viewport, listEl.children[safeIdx]);
        }

        if (safeIdx !== lastActiveIndex) {
            updateActiveClasses(listEl, safeIdx);
            scrollActiveLine(viewport, listEl.children[safeIdx]);
            lastActiveIndex = safeIdx;
            fl.lastSkinActiveIdx = safeIdx;
        }
    };
})();
