// =========================================================
//  popup-mascot.js
//  Renders the original Flying Lyrics Pink "Flyre-chan" SVG
//  mascot expressions for the footer rating widget.
//
//  Depends on: popup-state.js (window.FLYING_LYRICS.popup)
// =========================================================

(() => {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const POPUP = (window.FLYING_LYRICS.popup = window.FLYING_LYRICS.popup || {});

    const STATE_GRADIENTS = {
        idle: ['#fbcfe8', '#f472b6'],
        '1':  ['#f9a8d4', '#e879f9'],
        '2':  ['#fbcfe8', '#f472b6'],
        '3':  ['#fbcfe8', '#f472b6'],
        '4':  ['#fbcfe8', '#f472b6'],
        '5':  ['#f9a8d4', '#ec4899']
    };

    const STEM_TILTS = {
        '1': 'rotate(-10 38 14)',
        '2': 'rotate(-5 38 14)',
        '5': 'rotate(6 38 14)'
    };

    function svgEl(tag, attrs = {}) {
        const node = document.createElementNS(SVG_NS, tag);
        for (const [key, val] of Object.entries(attrs)) {
            node.setAttribute(key, String(val));
        }
        return node;
    }

    function appendNodes(parent, list) {
        list.forEach((spec) => parent.appendChild(svgEl(spec[0], spec[1])));
    }

    function buildDefs(stateKey) {
        const [c1, c2] = STATE_GRADIENTS[stateKey] || STATE_GRADIENTS.idle;
        const defs = svgEl('defs');

        const bodyGrad = svgEl('linearGradient', {
            id: 'flMascotBody', x1: '12', y1: '16', x2: '52', y2: '56', gradientUnits: 'userSpaceOnUse'
        });
        appendNodes(bodyGrad, [
            ['stop', { offset: '0%', 'stop-color': c1 }],
            ['stop', { offset: '100%', 'stop-color': c2 }]
        ]);

        const rimGrad = svgEl('linearGradient', {
            id: 'flMascotRim', x1: '18', y1: '20', x2: '46', y2: '52', gradientUnits: 'userSpaceOnUse'
        });
        appendNodes(rimGrad, [
            ['stop', { offset: '0%', 'stop-color': '#ffffff', 'stop-opacity': '0.78' }],
            ['stop', { offset: '100%', 'stop-color': '#ffffff', 'stop-opacity': '0.08' }]
        ]);

        defs.appendChild(bodyGrad);
        defs.appendChild(rimGrad);
        return defs;
    }

    function buildBodyShell(svg, stateKey) {
        const stemGroup = svgEl('g');
        if (STEM_TILTS[stateKey]) stemGroup.setAttribute('transform', STEM_TILTS[stateKey]);
        stemGroup.appendChild(svgEl('path', {
            d: 'M32 22 L32 10.5 C32 8.5 34.5 7.5 36.8 8.5 C41.5 10.5 44.5 13 44 16.5 C43.6 18.8 40.5 19.2 38 17.5 C36.2 16.3 35 16.2 35 18.2 L35 22 Z',
            fill: 'url(#flMascotBody)', stroke: '#db2777', 'stroke-opacity': '0.34',
            'stroke-width': '1.3', 'stroke-linejoin': 'round'
        }));
        svg.appendChild(stemGroup);

        appendNodes(svg, [
            ['path', { d: 'M12.5 38 C12.5 24 51.5 24 51.5 38', fill: 'none', stroke: '#f8fafc', 'stroke-width': '3.4', 'stroke-linecap': 'round' }],
            ['path', { d: 'M12.5 38 C12.5 24 51.5 24 51.5 38', fill: 'none', stroke: '#db2777', 'stroke-opacity': '0.3', 'stroke-width': '1.2', 'stroke-linecap': 'round' }],
            ['rect', { x: '8.5', y: '33.5', width: '6.5', height: '11', rx: '3.2', fill: '#f8fafc', stroke: '#db2777', 'stroke-opacity': '0.32', 'stroke-width': '1.2' }],
            ['rect', { x: '49', y: '33.5', width: '6.5', height: '11', rx: '3.2', fill: '#f8fafc', stroke: '#db2777', 'stroke-opacity': '0.32', 'stroke-width': '1.2' }],
            ['rect', { x: '13', y: '21', width: '38', height: '33', rx: '16.5', fill: 'url(#flMascotBody)', stroke: '#db2777', 'stroke-opacity': '0.34', 'stroke-width': '1.4' }],
            ['ellipse', { cx: '26', cy: '26.5', rx: '9.5', ry: '3.2', fill: 'url(#flMascotRim)', transform: 'rotate(-8 26 26.5)' }]
        ]);
    }

    const FACE_SPECS = {
        idle: [
            ['circle', { cx: '24', cy: '36', r: '3.4', fill: '#0f172a' }],
            ['circle', { cx: '40', cy: '36', r: '3.4', fill: '#0f172a' }],
            ['circle', { cx: '25.1', cy: '34.8', r: '1.2', fill: '#ffffff' }],
            ['circle', { cx: '41.1', cy: '34.8', r: '1.2', fill: '#ffffff' }],
            ['ellipse', { cx: '19.5', cy: '40.5', rx: '3.2', ry: '1.8', fill: '#e11d48', opacity: '0.45' }],
            ['ellipse', { cx: '44.5', cy: '40.5', rx: '3.2', ry: '1.8', fill: '#e11d48', opacity: '0.45' }],
            ['path', { d: 'M27.5 41.5 Q32 45.5 36.5 41.5', fill: 'none', stroke: '#0f172a', 'stroke-width': '2.2', 'stroke-linecap': 'round' }],
            ['path', { d: 'M52 15 L52 21 M52 15 L56 14 L56 19.5', fill: 'none', stroke: '#f472b6', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }],
            ['circle', { cx: '50.5', cy: '21.5', r: '1.8', fill: '#f472b6' }]
        ],
        '1': [
            ['path', { d: 'M22.5 38.5 Q21.5 45 22.5 51.5', fill: 'none', stroke: '#e0f2fe', 'stroke-width': '3.6', 'stroke-linecap': 'round' }],
            ['path', { d: 'M41.5 38.5 Q42.5 45 41.5 51.5', fill: 'none', stroke: '#e0f2fe', 'stroke-width': '3.6', 'stroke-linecap': 'round' }],
            ['path', { d: 'M20 33 L27 36 L20 39', fill: 'none', stroke: '#0f172a', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }],
            ['path', { d: 'M44 33 L37 36 L44 39', fill: 'none', stroke: '#0f172a', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }],
            ['path', { d: 'M27 45 Q29.5 42.5 32 45 Q34.5 42.5 37 45', fill: 'none', stroke: '#0f172a', 'stroke-width': '2.1', 'stroke-linecap': 'round' }],
            ['path', { d: 'M11 20 C9 18 6 20 8 23 L11 26 L14 23 C16 20 13 18 11 20 Z', fill: '#e11d48' }],
            ['path', { d: 'M11 19 L10.5 22 L12 23.5 L11 26', fill: 'none', stroke: '#ffffff', 'stroke-width': '1.2', 'stroke-linecap': 'round' }]
        ],
        '2': [
            ['ellipse', { cx: '24', cy: '36.5', rx: '3.4', ry: '3.8', fill: '#0f172a' }],
            ['ellipse', { cx: '40', cy: '36.5', rx: '3.4', ry: '3.8', fill: '#0f172a' }],
            ['circle', { cx: '25', cy: '35', r: '1.3', fill: '#ffffff' }],
            ['circle', { cx: '41', cy: '35', r: '1.3', fill: '#ffffff' }],
            ['path', { d: 'M20 31.5 Q24 30 27 32', fill: 'none', stroke: '#0f172a', 'stroke-width': '1.8', 'stroke-linecap': 'round' }],
            ['path', { d: 'M44 31.5 Q40 30 37 32', fill: 'none', stroke: '#0f172a', 'stroke-width': '1.8', 'stroke-linecap': 'round' }],
            ['circle', { cx: '21.2', cy: '41.8', r: '2.2', fill: '#e0f2fe' }],
            ['path', { d: 'M28 45.5 Q32 42 36 45.5', fill: 'none', stroke: '#0f172a', 'stroke-width': '2.2', 'stroke-linecap': 'round' }],
            ['path', { d: 'M51 14 C51 14 48 18 48 20 A3 3 0 0 0 54 20 C54 18 51 14 51 14 Z', fill: '#60a5fa', stroke: '#0284c7', 'stroke-opacity': '0.35', 'stroke-width': '0.9' }]
        ],
        '3': [
            ['ellipse', { cx: '23.5', cy: '36', rx: '4', ry: '4.4', fill: '#0f172a' }],
            ['ellipse', { cx: '40.5', cy: '36', rx: '4', ry: '4.4', fill: '#0f172a' }],
            ['circle', { cx: '22.2', cy: '34.2', r: '1.7', fill: '#ffffff' }],
            ['circle', { cx: '39.2', cy: '34.2', r: '1.7', fill: '#ffffff' }],
            ['circle', { cx: '24.8', cy: '37.6', r: '0.9', fill: '#ffffff' }],
            ['circle', { cx: '41.8', cy: '37.6', r: '0.9', fill: '#ffffff' }],
            ['ellipse', { cx: '18.5', cy: '41.5', rx: '3', ry: '1.7', fill: '#e11d48', opacity: '0.45' }],
            ['ellipse', { cx: '45.5', cy: '41.5', rx: '3', ry: '1.7', fill: '#e11d48', opacity: '0.45' }],
            ['path', { d: 'M29.5 43 Q32 41.5 34.5 43', fill: 'none', stroke: '#0f172a', 'stroke-width': '2.1', 'stroke-linecap': 'round' }],
            ['path', { d: 'M50 18 C50 18 48 21 48 22.5 A2 2 0 0 0 52 22.5 C52 21 50 18 50 18 Z', fill: '#e0f2fe', stroke: '#0284c7', 'stroke-opacity': '0.4', 'stroke-width': '0.9' }]
        ],
        '4': [
            ['path', { d: 'M19.5 37 Q23.5 32 27.5 37', fill: 'none', stroke: '#0f172a', 'stroke-width': '2.5', 'stroke-linecap': 'round' }],
            ['path', { d: 'M36.5 37 Q40.5 32 44.5 37', fill: 'none', stroke: '#0f172a', 'stroke-width': '2.5', 'stroke-linecap': 'round' }],
            ['ellipse', { cx: '18.5', cy: '40.5', rx: '3.4', ry: '1.9', fill: '#e11d48', opacity: '0.45' }],
            ['ellipse', { cx: '45.5', cy: '40.5', rx: '3.4', ry: '1.9', fill: '#e11d48', opacity: '0.45' }],
            ['path', { d: 'M26.5 41.5 Q32 46.8 37.5 41.5', fill: 'none', stroke: '#0f172a', 'stroke-width': '2.3', 'stroke-linecap': 'round' }],
            ['path', { d: 'M52 15 L53.2 18 L56.2 19.2 L53.2 20.4 L52 23.4 L50.8 20.4 L47.8 19.2 L50.8 18 Z', fill: '#fbbf24' }]
        ],
        '5': [
            ['path', { d: 'M20.5 35.5 C20.5 33 23.5 32.5 24 34.8 C24.5 32.5 27.5 33 27.5 35.5 C27.5 38 24 40 24 40 C24 40 20.5 38 20.5 35.5 Z', fill: '#9d174d' }],
            ['path', { d: 'M36.5 35.5 C36.5 33 39.5 32.5 40 34.8 C40.5 32.5 43.5 33 43.5 35.5 C43.5 38 40 40 40 40 C40 40 36.5 38 36.5 35.5 Z', fill: '#9d174d' }],
            ['ellipse', { cx: '18.2', cy: '41', rx: '3.6', ry: '2', fill: '#e11d48', opacity: '0.45' }],
            ['ellipse', { cx: '45.8', cy: '41', rx: '3.6', ry: '2', fill: '#e11d48', opacity: '0.45' }],
            ['path', { d: 'M26.5 42 Q32 48.5 37.5 42 Z', fill: '#9d174d', stroke: '#0f172a', 'stroke-width': '1.8', 'stroke-linejoin': 'round' }],
            ['path', { d: 'M12 16 C10.5 14.5 8 16 9.5 18.2 L12 20.8 L14.5 18.2 C16 16 13.5 14.5 12 16 Z', fill: '#f43f5e' }],
            ['path', { d: 'M53 15 L54.3 18.2 L57.5 19.5 L54.3 20.8 L53 24 L51.7 20.8 L48.5 19.5 L51.7 18.2 Z', fill: '#fbbf24' }]
        ]
    };

    POPUP.renderRatingMascot = function renderRatingMascot(container, stateKey = 'idle', animate = true) {
        if (!container) return;
        const resolvedKey = FACE_SPECS[stateKey] ? stateKey : 'idle';
        if (container.dataset.state === resolvedKey && !animate) return;

        const svg = svgEl('svg', { viewBox: '0 0 64 64', class: 'rating-mascot-svg', 'aria-hidden': 'true' });
        svg.appendChild(buildDefs(resolvedKey));
        buildBodyShell(svg, resolvedKey);
        appendNodes(svg, FACE_SPECS[resolvedKey]);

        container.replaceChildren(svg);
        container.dataset.state = resolvedKey;
        container.classList.remove('is-popping');
        if (animate) {
            void container.offsetWidth;
            container.classList.add('is-popping');
        }
    };
})();
