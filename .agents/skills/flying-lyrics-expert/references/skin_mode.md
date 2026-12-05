# Skin Mode Architecture & Open CSS Contract

This reference documents **Skin Mode (`pipMode: 'skin'`)** — Flying Lyrics' 3rd Picture-in-Picture mode, designed around a non-proprietary W3C CSS skinning contract and a completely detached DOM lyric pipeline.

---

## 0. Design Intent & Rationale (Human / Product Context)

Before modifying Skin Mode, keep the core product intentions behind its design in mind:

- **Leave Existing Modes Untouched:** Standard Document PiP (`'document'`, the default for all users) and Video/Borderless PiP (`'video'`) already have a battle-tested `<canvas>` pipeline. Skin Mode was built as a completely separate 3rd playground so radical layouts and experiments never risk breaking the classic modes.
- **Non-Proprietary & Accessible to Everyone:**
  - Instead of inventing a proprietary JSON theme format, skins use **plain standard W3C CSS** (`.css`), so any creator or AI assistant can build a skin without learning custom syntax. A one-click **Template** button downloads `flying-lyrics-skin-template.css` as an instant cheat sheet.
  - For non-coders, **10 built-in presets**, **Quick Color Overrides** (no-code color pickers), and in-window **`A-` / `A+`** lyric zoom make customization effortless without touching code.
- **Winamp-Level "Wild" Customization:** Presets should feel genuinely different—not just the same box recolored. `skin-base.css` intentionally avoids locking layout order, button sizes, or shapes so skins (like *Cyberpunk*, *GTA 6*, *Winamp Classic*, *Cassette Walkman*, and *Frutiger Aero*) can rearrange sections, reshape buttons, display custom banner/backdrop artwork, and run animations (paused when Eco Mode is on).
- **Why Lyrics Are Detached DOM & Controls Lock Symmetrically:**
  - Rendering lyrics as semantic DOM elements lets standard CSS style everything directly (colors, fonts, glow, uppercase, scrollbars) while staying read-only (no click-to-seek) to match Standard/Video PiP.
  - Because each skin owns its typography and backdrop, **Window Mode** was moved into **Visuals** (keeping **Settings** purely for behavior), and **Floating** ↔ **Skins** lock symmetrically so users never tweak settings that don't apply to their active mode.
  - **Mode-Switch Safeguard:** Both the 3-way Window Mode selector and the quick-enable button retain the 3-second cooldown and background-tab lock (`IS_PIP_OPEN`) to prevent the browser's failed-relaunch bug when switching modes outside the music tab.
- **Zero-Cost (\$0) Sharing & Store-Safe Security:**
  - Creators can share `.css` files (with an optional `@name` and `@preview` banner image) anywhere for free, or publish to a static GitHub Pages repo (`skins.json`) with **\$0** backend cost.
  - To protect user privacy and pass Chrome Web Store / Firefox AMO review cleanly, `skinSanitizer.js` strictly allowlists `fonts.googleapis.com/css2` `@import`s, strips other external URLs, and **Install from URL** only accepts GitHub/Gist hosts (avoiding broad `<all_urls>` permissions). Heavy custom skins stay in `chrome.storage.local` and are only exported in `.fly` backups when the heavy-data checkbox is enabled.
- **Firefox Policy:** Since Firefox lacks `documentPictureInPicture`, Skin Mode is simply disabled in the Firefox UI rather than offering a degraded experience.

---

## 1. Architecture Overview & Isolation Contract

Skin Mode runs inside Chromium's Document Picture-in-Picture window (`window.documentPictureInPicture.requestWindow` via [`launchSkinPip`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/pipDrivers.js#L178-L225)) and sets `fl.activePipType = 'skin'`.

- **Zero Impact on Legacy Modes:** Standard Document PiP (`'document'`) and Video / Borderless PiP (`'video'`) remain isolated. [`domBuilder.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/domBuilder.js), [`textDrawer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/textDrawer.js), [`layout.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/layout.js), and [`effects.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/effects.js) are never used or modified by Skin Mode.
- **Detached DOM Lyric Loop:** In [`renderer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer.js), when `fl.activePipType === 'skin'`, `renderLoop` performs track detection, lyric fetching, active-index lookup, `fl.syncPipControls(state, isWaitingState)`, `fl.updateSkinTrackCard(...)`, and `fl.renderSkinLyrics(activeIdx, isWaitingState)`, then skips all `<canvas>` work and polls at `250ms` (paused) / `100ms` (playing).

---

## 2. Module Map

### Content Runtime
- [`src/content/ui/skinSanitizer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/skinSanitizer.js): Pure CSS sanitizer (`fl.sanitizeSkinCss`) and header metadata parser (`fl.parseSkinCssMetadata`).
- [`src/content/ui/skinDomBuilder.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/skinDomBuilder.js): Builds the semantic Skin PiP DOM shell strictly via `createElement` / `textContent` / `fl.setButtonSvg` (zero `innerHTML`). Binds playback, Shuffle, Repeat, Like, Seeker, CC, Back-to-tab, and `A-`/`A+` zoom.
- [`src/content/ui/skinLyricsRenderer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/skinLyricsRenderer.js): Read-only DOM lyric renderer (`fl.renderSkinLyrics`). Rebuilds `.fl-lyric-line` nodes only on lyric/translation diff and updates `.is-past` / `.is-active` / `.is-future` + scroll position only when `activeIdx` changes.
- [`src/content/ui/skinManager.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/skinManager.js): Applies preset `<link>` or sanitized custom `<style>`, injects no-code `--fl-*` overrides, sets `--fl-font-scale` / `data-fl-skin` / `data-fl-eco`, and diff-updates the track card (`fl.updateSkinTrackCard`).
- **Host Hooks:** [`selectors.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/selectors.js) (additive `album` + `clickShuffle`/`getShuffleState`/`clickRepeat`/`getRepeatState`/`clickLike`/`getLikeState`), [`pipDrivers.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/pipDrivers.js), [`renderer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer.js), [`pipSync.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/pipSync.js), [`ui.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui.js), [`settingsReceiver.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/content/settingsReceiver.js), [`launcher.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/launcher.js).

### Skin Assets (`src/content/skins/`)
- `skin-base.css`: Minimal structural reset + Eco (`body[data-fl-eco="true"]`) & `prefers-reduced-motion` animation pausing; intentionally leaves flex/grid `order`, button sizes, and shapes open for skins to override.
- `skin-template.css`: Self-documented starter `.css` file downloadable from the popup.
- `presets/*.css` & `assets/*.jpg`: 10 built-in presets (`cyberpunk`, `gta6`, `eink`, `arcade`, `retro-hifi`, `winamp-classic`, `frutiger-aero`, `walkman`, `lofi-rain`, `liquid-glass`), each paired with a compressed JPEG banner/backdrop (`~6–33 KB`).

### Popup Skin Studio (`src/popup/`)
- [`popup.html`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/popup.html), [`controls-skins.css`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/css/controls-skins.css), [`popup-constants.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-constants.js), [`popup-state.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-state.js)
- [`popup-settings.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-settings.js): 3-way Window Mode (`popup.switchPipMode`) with background-tab guard & 3s cooldown.
- [`popup-visuals.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-visuals.js): 3-way sub-tabs (`Floating | Skins | Interface`) + symmetric lock (`popup.applySkinModeLockState`).
- [`popup-skins.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-skins.js) & [`popup-skins-community.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-skins-community.js): Vertically scrollable horizontal banner gallery (`Installed | Community`), Quick Color Overrides, Custom CSS editor (`Apply CSS` / `Save to Gallery` / `+ Banner Img` / `.css` I/O / `Template`), and GitHub Pages community fetch.

---

## 3. Public DOM & CSS Contract

All built-in presets and user `.css` skins target this frozen semantic DOM tree:

```html
<body class="fl-skin-root" data-fl-skin="..." data-fl-state="playing|paused|waiting" data-fl-eco="true|false">
  <div class="fl-skin-shell">
    <div class="fl-deco-1" aria-hidden="true"></div>
    <div class="fl-deco-2" aria-hidden="true"></div>

    <header class="fl-header">
      <div class="fl-brand">FLYING LYRICS</div>
      <div class="fl-header-right">
        <div id="sync-indicator" class="fl-sync-badge">...</div>
        <button id="back-btn" class="fl-back-btn">⤺</button>
      </div>
    </header>

    <section class="fl-track-card">
      <img id="skin-cover-art" class="fl-cover-art" alt="" />
      <div class="fl-track-meta">
        <div id="skin-track-title" class="fl-track-title"></div>
        <div id="skin-track-artist" class="fl-track-artist"></div>
        <div id="skin-track-album" class="fl-track-album"></div>
      </div>
      <button id="skin-like-btn" class="btn fl-btn fl-btn-like" aria-pressed="false"></button>
    </section>

    <main id="skin-lyrics-viewport" class="fl-lyrics-viewport">
      <div id="skin-lyrics-list" class="fl-lyrics-list">
        <div class="fl-lyric-line is-past|is-active|is-future" data-index="0">
          <div class="fl-lyric-romaji"></div>
          <div class="fl-lyric-text"></div>
          <div class="fl-lyric-trans"></div>
        </div>
      </div>
    </main>

    <footer id="ui-container" class="fl-controls-deck">
      <div class="fl-progress-row">
        <span id="skin-time-current" class="fl-time-current">00:00</span>
        <div id="seeker-container" class="fl-seeker-track">
          <div id="seeker-bar" class="fl-seeker-fill"></div>
        </div>
        <span id="skin-time-duration" class="fl-time-duration">00:00</span>
      </div>
      <div class="fl-utility-row">
        <button id="skin-font-dec" class="btn fl-btn fl-btn-font-dec">A-</button>
        <button id="skin-font-inc" class="btn fl-btn fl-btn-font-inc">A+</button>
        <button id="mute-btn" class="btn fl-btn fl-btn-mute"></button>
        <button id="cc-btn" class="btn fl-btn fl-btn-cc"></button>
      </div>
      <div id="controls" class="fl-controls-row">
        <button id="skin-shuffle-btn" class="btn fl-btn fl-btn-shuffle" aria-pressed="false"></button>
        <button id="prev" class="btn fl-btn fl-btn-prev"></button>
        <button id="playpause" class="btn fl-btn fl-btn-play"></button>
        <button id="next" class="btn fl-btn fl-btn-next"></button>
        <button id="skin-repeat-btn" class="btn fl-btn fl-btn-repeat" data-repeat="off|all|one"></button>
      </div>
    </footer>
  </div>
  <div id="size-warning" class="fl-size-warning">...</div>
  <div id="seeker-tooltip" class="fl-seeker-tooltip"></div>
</body>
```

### Standard Override Custom Properties
`--fl-bg`, `--fl-surface`, `--fl-border`, `--fl-accent`, `--fl-lyric-active`, `--fl-lyric-inactive`, `--fl-font-scale` (controlled by `A-` / `A+` from `0.7` to `1.6`).

---

## 4. MV3 Security & CSS Sanitizer (`skinSanitizer.js`)

- **Size Cap:** 163,840 characters (160 KB).
- **`@import` Allowlist:** Only `@import` rules pointing to `https://fonts.googleapis.com/css2?...` are preserved; all other `@import` and `@charset` rules are stripped.
- **`url()` Policy:** External `url(http/https/...)` references are stripped (except allowlisted Google Fonts `@import` URLs). Inline `data:image/(svg+xml|png|webp|jpeg)` data URIs are allowed up to 96 KB (`98,304` chars).
- **Legacy Vector Stripping:** Blocks `expression(`, `-moz-binding`, `behavior:`, and `</style>`.
- **Optional `.css` Header Metadata:** `/* @name: ... */` and `/* @preview: data:image/... */` (parsed by `fl.parseSkinCssMetadata`).
- **AMO Compliance:** Zero `innerHTML` usage across all Skin Mode JS files.

---

## 5. Storage, Backup & Quota Design

| Key | Storage Area | Notes |
| :--- | :--- | :--- |
| `skinPreset` | `chrome.storage.sync` | Active preset ID or `'custom'` (default `'cyberpunk'`). |
| `skinCustomOverrides` | `chrome.storage.sync` | `{ enabled, bg, accent, lyricActive, lyricInactive }`. |
| `skinFontScale` | `chrome.storage.sync` | `0.7`–`1.6` (default `1.0`). |
| `customSkinCss` | `chrome.storage.local` | Raw active custom CSS string (kept out of `syncKeys` to avoid 8 KB sync item cap). |
| `savedCustomSkins` | `chrome.storage.local` | Array of `{ id, name, css, preview, sourceUrl }` soft-capped at **30 entries**. Community skins store their banner URL string (0 KB image overhead); uploaded `+ Banner Img` files are client-side compressed to 360px JPEG (quality `0.72`). |
| `communitySkinsCache` | `chrome.storage.local` | `{ ts, items }` cached for **1 hour**; stripped from `.fly` exports. |

- **`.fly` Backups ([`popup-backup.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-backup.js)):** `customSkinCss` and `savedCustomSkins` are exported **only** when `#toggle-backup-cache` (`backupIncludeCache`) is checked.

---

## 6. Popup Navigation, Guards & Cross-Browser Policy

- **Window Mode Placement:** The 3-way **Window Mode** bar (`Standard` | `Skin` | `Borderless`) sits at the top of **Visuals** above `Floating | Skins | Interface`. `pipMode` defaults to `'document'`.
- **Symmetric Locking:** When `pipMode === 'skin'`, `Visuals → Floating` locks; when `pipMode !== 'skin'`, `Visuals → Skins` locks (with a 1-click `Enable` button wired to `popup.switchPipMode('skin')`). On popup load, `Visuals` auto-selects `Skins` in Skin Mode and `Floating` otherwise.
- **Safeguards:** Both `#pip-mode-group` and `#btn-quick-enable-skin` share the background-tab lock (`IS_PIP_OPEN`) and 3-second cooldown.
- **Firefox Policy:** `Skin` is disabled in the Firefox popup (`Chromium only`), and `launchPip()` falls back to `launchVideoPip()` if `pipMode: 'skin'` arrives via Cloud Sync.

---

## 7. Community Skin Gallery Protocol

- **Index URL:** `COMMUNITY_SKINS_URL` = `https://crlyzd.github.io/flying-lyrics-skins/skins.json`
- **Allowed Hosts (`ALLOWED_SKIN_URL_HOSTS`):** `crlyzd.github.io`, `raw.githubusercontent.com`, `gist.githubusercontent.com` (declared in `host_permissions` in both `manifest.chrome.json` and `manifest.firefox.json`).
- **Expected `skins.json` Format:** Array (or `{ skins: [...] }`) of objects:
  ```json
  [
    {
      "id": "miami-nights-84",
      "name": "Miami Nights 84",
      "author": "@synthkid",
      "cssUrl": "https://crlyzd.github.io/flying-lyrics-skins/skins/miami-nights-84.css",
      "banner": "https://crlyzd.github.io/flying-lyrics-skins/banners/miami-nights-84.jpg"
    }
  ]
  ```

---

## 8. SOP — Adding a New Built-In Preset

1. Create `src/content/skins/presets/<id>.css` targeting the Section 3 DOM contract and `url('../assets/<id>.jpg')`.
2. Add compressed banner/backdrop artwork (`~10–35 KB`) at `src/content/skins/assets/<id>.jpg`.
3. Register `{ id, name, sub, asset }` in `SKIN_PRESETS` inside [`src/popup/js/popup-constants.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-constants.js).
4. Add both `src/content/skins/presets/<id>.css` and `src/content/skins/assets/<id>.jpg` to `web_accessible_resources[0].resources` in **both** [`manifest.chrome.json`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/manifest.chrome.json) and [`manifest.firefox.json`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/manifest.firefox.json).
5. Run `node tools/target.js chrome`, `node tools/validate.js`, and `node tools/build.js --all` to confirm 0 errors.
