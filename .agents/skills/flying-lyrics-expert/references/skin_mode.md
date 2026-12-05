# Skin Mode Architecture & Open CSS Contract

This reference documents **Skin Mode (`pipMode: 'skin'`)** — Flying Lyrics' 3rd Picture-in-Picture mode, designed around a non-proprietary W3C CSS skinning contract and a completely detached DOM lyric pipeline.

---

## 0. Design Intent & Rationale (Human / Product Context)

Before modifying Skin Mode, keep the core product intentions behind its design in mind:

- **Leave Existing Modes Untouched:** Standard Document PiP (`'document'`, the default for all users) and Video/Borderless PiP (`'video'`) already have a battle-tested `<canvas>` pipeline. Skin Mode was built as a completely separate 3rd playground so radical layouts and experiments never risk breaking the classic modes.
- **Non-Proprietary & Accessible to Everyone:**
  - Instead of inventing a proprietary JSON theme format, skins use **plain standard W3C CSS** (`.css`), so any creator or AI assistant can build a skin without learning custom syntax. A one-click **Template** button downloads `flying-lyrics-skin-template.css` as an instant cheat sheet.
  - For non-coders, **10 built-in presets**, one-click **Community Gallery** installs, optional **Smaller Skin Images** compression, and in-window **`A-` / `A+`** lyric zoom make customization effortless without touching code.
- **Winamp-Level "Wild" Customization:** Presets should feel genuinely different—not just the same box recolored. `skin-base.css` intentionally avoids locking layout order, button sizes, or shapes so skins (like *Cyberpunk*, *GTA 6*, *Winamp Classic*, *Cassette Walkman*, and *Frutiger Aero*) can rearrange sections, reshape buttons, display custom banner/backdrop artwork, and run animations (paused when Eco Mode is on).
- **Why Lyrics Are Detached DOM & Controls Lock Symmetrically:**
  - Rendering lyrics as semantic DOM elements lets standard CSS style everything directly (colors, fonts, glow, uppercase, scrollbars) while staying read-only (no click-to-seek) to match Standard/Video PiP.
  - Because each skin owns its typography and backdrop, **Window Mode** was moved into **Visuals** (keeping **Settings** purely for behavior), and **Floating** ↔ **Skins** lock symmetrically so users never tweak settings that don't apply to their active mode.
  - **Mode-Switch Safeguard:** Both the 3-way Window Mode selector and the quick-enable button retain the 3-second cooldown and background-tab lock (`IS_PIP_OPEN`) to prevent the browser's failed-relaunch bug when switching modes outside the music tab.
- **Zero-Cost (\$0) Sharing & Store-Safe Security:**
  - Creators can share `.css` files (with an optional `@name` and `@preview` banner image) anywhere for free, or publish to a static GitHub Pages repo (`skins.json`) with **\$0** backend cost.
  - To protect user privacy and pass Chrome Web Store / Firefox AMO review cleanly, `skinSanitizer.js` strictly allowlists `fonts.googleapis.com/css2` `@import`s, strips other external URLs, and **Install from URL** only accepts GitHub/Gist hosts (avoiding broad `<all_urls>` permissions). Heavy custom skins stay in `chrome.storage.local` and are only exported in `.fly` backups when the heavy-data checkbox is enabled.
- **Firefox Policy:** Skin Mode uses `supportsDocPip` capability detection (`hasDocPip` via `IS_PIP_OPEN` or a `Firefox >= 151` UA fallback), unlocking Skin Mode on Firefox `151+` while gracefully falling back to Borderless Video PiP on older Firefox releases.

---

## 1. Architecture Overview & Isolation Contract

Skin Mode runs inside the Document Picture-in-Picture window (`window.documentPictureInPicture.requestWindow` on Chromium and Firefox `151+` via [`launchSkinPip`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/pipDrivers.js#L180-L227)) and sets `fl.activePipType = 'skin'`.

- **Zero Impact on Legacy Modes:** Standard Document PiP (`'document'`) and Video / Borderless PiP (`'video'`) remain isolated. [`domBuilder.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/domBuilder.js), [`textDrawer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/textDrawer.js), [`layout.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/layout.js), and [`effects.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/effects.js) are never used or modified by Skin Mode.
- **Detached DOM Lyric Loop:** In [`renderer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer.js), when `fl.activePipType === 'skin'`, `renderLoop` performs track detection and lyric fetching, then delegates to `fl.runSkinTick()` in [`skinTick.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/skinTick.js) (`fl.syncPipControls`, `fl.updateSkinTrackCard`, `fl.renderSkinLyrics`), skipping all `<canvas>` work. It sleeps at `500 ms` when the window is smaller than `180×220` and paces ticks at `600 ms` idle / `150 ms` playing with Eco Mode ON (`250 ms` / `100 ms` with Eco Mode OFF).

---

## 2. Module Map

### Content Runtime
- [`src/content/ui/skinSanitizer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/skinSanitizer.js): Pure CSS sanitizer (`fl.sanitizeSkinCss`) and header metadata parser (`fl.parseSkinCssMetadata`).
- [`src/content/ui/skinDomBuilder.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/skinDomBuilder.js): Builds the semantic Skin PiP DOM shell strictly via `createElement` / `textContent` / `fl.setButtonSvg` (zero `innerHTML`). Binds playback, Shuffle, Repeat, Like, Seeker, CC, Back-to-tab, and `A-`/`A+` zoom.
- [`src/content/ui/skinLyricsRenderer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/skinLyricsRenderer.js): Read-only DOM lyric renderer (`fl.renderSkinLyrics`). Performs full-list structural diffing (`hasStructureChanged`, `captureSnapshot`), patches async `.fl-lyric-romaji`/`.fl-lyric-trans` updates in place (`patchLineEnrichments`), updates `.is-past` / `.is-active` / `.is-future` + scroll position when `activeIdx` changes (or earlier rows resize), and renders 30s rotating waiting quotes (`.is-waiting-quote`).
- [`src/content/ui/skinManager.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/skinManager.js): Applies preset `<link>` or sanitized custom `<style>`, sets `--fl-font-scale` / `data-fl-skin` / `data-fl-eco`, and diff-updates the track card (`fl.updateSkinTrackCard`, using `removeAttribute('src')` + `.is-empty` for empty cover art).
- **Host Hooks:** [`selectors.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/selectors.js) (additive `album` + `clickShuffle`/`getShuffleState`/`clickRepeat`/`getRepeatState`/`clickLike`/`getLikeState`), [`pipDrivers.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/pipDrivers.js), [`renderer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer.js), [`skinTick.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/skinTick.js), [`emptyStateQuotes.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/emptyStateQuotes.js), [`pipSync.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/pipSync.js), [`ui.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui.js), [`settingsReceiver.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/content/settingsReceiver.js), [`launcher.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/launcher.js).

### Skin Assets (`src/content/skins/`)
- `skin-base.css`: Minimal structural reset + Eco (`body[data-fl-eco="true"]`) & `prefers-reduced-motion` animation pausing; intentionally leaves flex/grid `order`, button sizes, and shapes open for skins to override.
- `skin-template.css`: Self-documented starter `.css` file downloadable from the popup.
- `presets/*.css` & `assets/*.jpg`: 10 built-in presets (`cyberpunk`, `gta6`, `eink`, `arcade`, `retro-hifi`, `winamp-classic`, `frutiger-aero`, `walkman`, `lofi-rain`, `liquid-glass`), each paired with a compressed JPEG banner/backdrop (`~6–33 KB`).

### Popup Skin Studio (`src/popup/`)
- [`popup.html`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/popup.html), [`controls-skins.css`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/css/controls-skins.css), [`controls-skins-drawer.css`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/css/controls-skins-drawer.css), [`popup-constants.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-constants.js), [`popup-state.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-state.js)
- [`popup-settings.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-settings.js): 3-way Window Mode (`popup.switchPipMode`) with background-tab guard, `supportsDocPip` capability detection, & 3s cooldown.
- [`popup-visuals.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-visuals.js): 3-way sub-tabs (`Floating | Skins | Interface`) + symmetric lock (`popup.applySkinModeLockState`).
- [`popup-skins.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-skins.js), [`popup-skins-gallery.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-skins-gallery.js), [`popup-skins-community.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-skins-community.js), & [`popup-skins-assets.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-skins-assets.js): Searchable, A-Z sorted gallery (`Installed` split into `Presets` & `Installed & Custom` with `N / 30` counter and `#skin-limit-banner`, `Community` with lazy `https://` banners), **Smaller Skin Images** client-side WebP downscaler, Custom CSS drawer (`Apply CSS` / `Save to Gallery` / `+ Banner Img` / `.css` I/O / `Template` / GitHub & Gist raw URL fetch), and GitHub Pages community fetch.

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
      <img id="skin-cover-art" class="fl-cover-art is-empty" alt="" />
      <div class="fl-track-meta">
        <div id="skin-track-title" class="fl-track-title"></div>
        <div id="skin-track-artist" class="fl-track-artist"></div>
        <div id="skin-track-album" class="fl-track-album"></div>
      </div>
      <button id="skin-like-btn" class="btn fl-btn fl-btn-like" aria-pressed="false"></button>
    </section>

    <main id="skin-lyrics-viewport" class="fl-lyrics-viewport">
      <div id="skin-lyrics-list" class="fl-lyrics-list">
        <div class="fl-lyric-line is-past|is-active|is-future" data-index="0"> <!-- plus optional .is-waiting-quote -->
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

### Base CSS Custom Properties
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
| `skinFontScale` | `chrome.storage.sync` | `0.7`–`1.6` (default `1.0`). |
| `skinLowQualityAssets` | `chrome.storage.sync` | Boolean (default `false`). When enabled, downscales inline raster `data:image` URIs (`>= 16,384` chars) to `480px` max edge / `0.70` alpha-preserving WebP on install/import. |
| `customSkinCss` | `chrome.storage.local` | Raw active custom CSS string (kept out of `syncKeys` to avoid 8 KB sync item cap). |
| `savedCustomSkins` | `chrome.storage.local` | Array of `{ id, name, css, preview, sourceUrl }` **hard-capped at 30 entries** (`MAX_SAVED_SKINS = 30`). Saves at 30/30 are blocked with `#skin-limit-banner` (no silent eviction) and persist atomically before state commit. Community skins store their banner URL string (0 KB image overhead); uploaded `+ Banner Img` files are client-side compressed to 360px JPEG (quality `0.72`). |
| `communitySkinsCache` | `chrome.storage.local` | `{ ts, items }` cached for **1 hour**; stripped from `.fly` exports. |

- **`.fly` Backups ([`popup-backup.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/popup-backup.js), [`import.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/pages/import.js)):** `customSkinCss` and `savedCustomSkins` are exported **only** when `#toggle-backup-cache` (`backupIncludeCache`) is checked; Firefox `import.js` validates and imports Skin Mode keys (`skinPreset`, `skinFontScale`, `skinLowQualityAssets`, `customSkinCss`, `savedCustomSkins`) with matching sanitization caps.

---

## 6. Popup Navigation, Guards & Cross-Browser Policy

- **Window Mode Placement:** The 3-way **Window Mode** bar (`Standard` | `Skin` | `Borderless`) sits at the top of **Visuals** above `Floating | Skins | Interface`. `pipMode` defaults to `'document'`.
- **Symmetric Locking:** When `pipMode === 'skin'`, `Visuals → Floating` locks; when `pipMode !== 'skin'`, `Visuals → Skins` locks (with a 1-click `Enable` button wired to `popup.switchPipMode('skin')`). On popup load, `Visuals` auto-selects `Skins` in Skin Mode and `Floating` otherwise.
- **Safeguards:** Both `#pip-mode-group` and `#btn-quick-enable-skin` share the background-tab lock (`IS_PIP_OPEN`) and 3-second cooldown.
- **Firefox Policy:** `popup-settings.js` uses `supportsDocPip` capability detection (live `hasDocPip` from `IS_PIP_OPEN` on active music tabs, falling back to `Firefox >= 151` UA detection when no music tab is open), enabling Skin Mode on Firefox `151+` and disabling it with a tooltip on older versions. `launchPip()` falls back to `launchVideoPip()` if `!hasDocPip`.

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
