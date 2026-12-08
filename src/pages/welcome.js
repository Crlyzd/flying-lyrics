// src/pages/welcome.js

function closeWelcomeTab() {
    chrome.tabs.getCurrent((tab) => {
        if (tab && tab.id) {
            chrome.tabs.remove(tab.id);
        } else {
            window.close();
        }
    });
}

function redirectToMusicTab() {
    chrome.tabs.query({}, (tabs) => {
        const musicTabs = tabs.filter(t =>
            t.url && (t.url.includes('open.spotify.com') || t.url.includes('music.youtube.com'))
        );

        musicTabs.sort((a, b) => {
            if (a.audible && !b.audible) return -1;
            if (!a.audible && b.audible) return 1;
            return (b.lastAccessed || 0) - (a.lastAccessed || 0);
        });

        const musicTab = musicTabs[0];
        if (!musicTab) {
            chrome.tabs.create({ url: 'https://music.youtube.com' }, closeWelcomeTab);
            return;
        }

        chrome.tabs.update(musicTab.id, { active: true });
        chrome.windows.update(musicTab.windowId, { focused: true }, () => {
            chrome.tabs.reload(musicTab.id);
            closeWelcomeTab();
        });
    });
}

function getPermissionPromptCopy(status) {
    if (!status.hasCore && !status.hasCommunity) {
        return 'Site access is needed for Spotify, YouTube Music, lyric lookup, and Community Skins.';
    }
    if (!status.hasCore) {
        return 'Site access is needed for Spotify, YouTube Music, and lyric lookup.';
    }
    return 'Site access is needed to browse and install Community Skins from GitHub.';
}

function initPermissionBanner() {
    const perms = window.FLYING_LYRICS?.permissions;
    const banner = document.getElementById('permission-banner');
    const bannerText = document.getElementById('permission-banner-text');
    const btnGrant = document.getElementById('btn-grant-permissions');
    if (!perms || !banner || !bannerText || !btnGrant) return;

    let pendingOrigins = [];

    async function refreshStatus() {
        const status = await perms.getMissingStatus();
        if (!status || status.hasAll) {
            pendingOrigins = [];
            banner.classList.remove('visible');
            return;
        }
        pendingOrigins = perms.getMissingOriginsList(status);
        bannerText.textContent = getPermissionPromptCopy(status);
        banner.classList.add('visible');
    }

    refreshStatus();

    btnGrant.addEventListener('click', () => {
        if (!pendingOrigins.length) return;
        // Must invoke requestOriginsSync synchronously before any await for Firefox gesture token
        const reqPromise = perms.requestOriginsSync(pendingOrigins);
        btnGrant.disabled = true;
        reqPromise.then((res) => {
            if (res?.unsupported) {
                bannerText.textContent = 'Enable site access in your browser extension settings.';
                return;
            }
            btnGrant.disabled = false;
            refreshStatus();
        });
    });
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const NOTE_PATHS = [
    'M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z',
    'M20 3l-11 2v10.55A3.5 3.5 0 1 0 11 18.5V8.7l7-1.27v5.62A3.5 3.5 0 1 0 20 16V3z',
    'M11 3v12.55A3.5 3.5 0 1 0 13 18.5V3h-2z'
];
const NOTE_COLORS = ['#06b6d4', '#22d3ee', '#ec4899', '#f472b6', '#f59e0b', '#fff6bd'];

function createMusicNoteNode() {
    const note = document.createElement('span');
    note.className = 'floating-note';
    note.setAttribute('aria-hidden', 'true');

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', NOTE_PATHS[Math.floor(Math.random() * NOTE_PATHS.length)]);

    svg.appendChild(path);
    note.appendChild(svg);
    return note;
}

function spawnMusicNote(originX, originY) {
    const note = createMusicNoteNode();
    const size = 15 + Math.random() * 8;
    const color = NOTE_COLORS[Math.floor(Math.random() * NOTE_COLORS.length)];
    const startX = originX + (Math.random() - 0.5) * 24;
    const startY = originY + (Math.random() - 0.5) * 16;
    const driftX = (Math.random() - 0.5) * 56;
    const riseY = -(42 + Math.random() * 38);
    const rotMid = (Math.random() - 0.5) * 28;
    const rotEnd = rotMid + (Math.random() - 0.5) * 32;

    note.style.left = `${startX}px`;
    note.style.top = `${startY}px`;
    note.style.width = `${size}px`;
    note.style.height = `${size}px`;
    note.style.color = color;
    note.style.setProperty('--drift-x', `${driftX.toFixed(1)}px`);
    note.style.setProperty('--rise-y', `${riseY.toFixed(1)}px`);
    note.style.setProperty('--rot-mid', `${rotMid.toFixed(1)}deg`);
    note.style.setProperty('--rot-end', `${rotEnd.toFixed(1)}deg`);

    document.body.appendChild(note);

    const removeNote = () => note.remove();
    note.addEventListener('animationend', removeNote, { once: true });
    setTimeout(removeNote, 1000);
}

function initMusicSprout() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    document.addEventListener('click', (e) => {
        let originX = e.clientX;
        let originY = e.clientY;
        if (originX === 0 && originY === 0 && e.target instanceof Element) {
            const rect = e.target.getBoundingClientRect();
            originX = rect.left + rect.width / 2;
            originY = rect.top + rect.height / 2;
        }
        for (let i = 0; i < 4; i++) {
            spawnMusicNote(originX, originY);
        }
    });
}

document.addEventListener('DOMContentLoaded', () => {
    const consentCheckbox = document.getElementById('consent-checkbox');
    const toggleCard = document.getElementById('toggle-card');
    const btnClose = document.getElementById('btn-close');

    chrome.tabs.getCurrent((tab) => {
        if (tab && tab.id) {
            FLYING_LYRICS.storage.set({ welcomeTabId: tab.id });
        }
    });

    FLYING_LYRICS.storage.get({ telemetryConsent: true }, (items) => {
        consentCheckbox.checked = !!items.telemetryConsent;
    });

    consentCheckbox.addEventListener('change', () => {
        FLYING_LYRICS.storage.set({ telemetryConsent: consentCheckbox.checked });
    });

    toggleCard.addEventListener('click', (e) => {
        if (e.target !== consentCheckbox && !e.target.classList.contains('slider') && !e.target.classList.contains('switch')) {
            consentCheckbox.checked = !consentCheckbox.checked;
            consentCheckbox.dispatchEvent(new Event('change'));
        }
    });

    btnClose.addEventListener('click', redirectToMusicTab);
    initPermissionBanner();
    initMusicSprout();
});
