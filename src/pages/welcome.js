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
});
