(() => {
    const fl = window.FLYING_LYRICS;

    let lastLinesSignature = '';
    let lastActiveIndex = -1;
    let lastShowTranslation = null;

    function computeSignature(lines, isWaitingState) {
        const mode = isWaitingState ? 'w' : 'l';
        if (!Array.isArray(lines) || lines.length === 0) return `${mode}|empty`;
        const first = lines[0];
        const last = lines[lines.length - 1];
        return `${mode}|${lines.length}|${first?.text}|${first?.romaji}|${first?.translation}|${last?.text}|${last?.translation}`;
    }

    function buildLineNode(doc, line, idx, isWaitingState) {
        const row = doc.createElement('div');
        row.className = line.isWaitingQuote
            ? 'fl-lyric-line is-future is-waiting-quote'
            : 'fl-lyric-line is-future';
        row.dataset.index = String(idx);

        const romajiEl = doc.createElement('div');
        romajiEl.className = 'fl-lyric-romaji';
        romajiEl.textContent = isWaitingState ? '' : (line.romaji || '');

        const textEl = doc.createElement('div');
        textEl.className = 'fl-lyric-text';
        textEl.textContent = line.text || '';

        const transEl = doc.createElement('div');
        transEl.className = 'fl-lyric-trans';
        if (!isWaitingState && fl.showTranslation && line.translation) {
            transEl.textContent = `(${line.translation})`;
        }

        row.append(romajiEl, textEl, transEl);
        return row;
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
        lastLinesSignature = '';
        lastActiveIndex = -1;
        lastShowTranslation = null;
    };

    /**
     * Renders read-only semantic DOM lyrics for Skin Mode.
     * Diffs line content and active index to ensure zero per-frame DOM churn.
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
        const sig = computeSignature(lines, isWaitingState);
        const needsRebuild = forceRebuild || sig !== lastLinesSignature || lastShowTranslation !== fl.showTranslation;

        if (needsRebuild) {
            const frag = doc.createDocumentFragment();
            for (let i = 0; i < lines.length; i++) {
                frag.appendChild(buildLineNode(doc, lines[i], i, isWaitingState));
            }
            listEl.replaceChildren(frag);
            lastLinesSignature = sig;
            lastShowTranslation = fl.showTranslation;
            lastActiveIndex = -1;
        }

        const safeIdx = isWaitingState ? 0 : Math.max(0, Math.min(lines.length - 1, activeIdx));
        if (safeIdx !== lastActiveIndex) {
            updateActiveClasses(listEl, safeIdx);
            scrollActiveLine(viewport, listEl.children[safeIdx]);
            lastActiveIndex = safeIdx;
            fl.lastSkinActiveIdx = safeIdx;
        }
    };
})();
