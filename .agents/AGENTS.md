# Flying Lyrics Development & Architecture Rules

Welcome to the **Flying Lyrics** repository. This document defines the engineering standards, Manifest V3 constraints, UI/rendering guidelines, architectural rules, and operational protocols for AI agents developing this project.

---

## 1. Core Principles & Repository Boundaries

1. **Isolation & Clean Codebase**:
   - Agent customizations, rules, and skills reside strictly inside `.agents/` (tracked in Git; keep machine-specific overrides in `.agents/local/`).
   - For sibling repository paths across different machines (e.g. home vs. work PC), always check `.agents/local/paths.md` first before falling back to relative sibling directories like `../flying-lyrics-skins`.
   - Do NOT create arbitrary files outside `src/`, `assets/`, or root configuration (`manifest.json`, `build.bat`, `README.md`, `history.md`).
2. **Vanilla JavaScript & Modern Web APIs**:
   - The extension uses modern **Vanilla JavaScript (ES6+ Modules / MV3 Scripts)** without external bundling frameworks.
   - Do NOT introduce heavy node modules or npm bundlers into the extension content scripts unless explicitly requested. Keep the extension lightweight and fast.
3. **Manifest V3 Service Worker Lifecycle**:
   - The background service worker (`src/background/background.js`) is ephemeral and can shut down at any time.
   - Never store transient state in global variables within `background.js` expecting them to persist long-term. Always rely on `chrome.storage.sync` or `chrome.storage.local`.
   - Content scripts operate in isolated worlds (`ISOLATED`), while `mainWorldHook.js` operates in `MAIN` world to access web player internals.
4. **Mandatory Artifact-Based Planning (Strict Agent Rule)**:
   - Every architectural proposal, multi-step execution plan, or refactoring roadmap MUST be written into a dedicated markdown artifact file (e.g., in the active agent conversation artifact directory or workspace planning doc).
   - Agents are **STRICTLY FORBIDDEN** from outputting extensive implementation or architectural plans directly in the conversational chat response. Chat responses must remain concise and direct the user to the generated artifact.
5. **Mandatory History & Mistake Memory Consultation**:
   - Every time an agent plans or modifies code, the agent **MUST** inspect [`history.md`](history.md).
   - Agents must log code change gists after making modifications and immediately record any mistakes flagged by the user into the `[MISTAKE]` registry in `history.md`.

---

## 2. Architecture & File Organization

- **`src/background/`**: Background Service Worker orchestrator and modules imported via `importScripts()` in `background.js`:
  - `background.js`: Service worker lifecycle, extension install/update handlers, runtime message routing, `chrome.storage.session` `flDevTemporary` persistence, and dev provider simulator triggers.
  - `storage.js`: Centralized Chrome storage API abstraction (`FLYING_LYRICS.storage`) with dynamic sync/local switching and `readRawArea` / `readDefaultsArea` error-fallback hardening.
  - `romanizer.js`: Multi-language transliteration engine (Japanese Kana/Kanji, Korean Hangul, Mandarin Pinyin).
  - `analytics.js`: Privacy-respecting Google Analytics 4 telemetry module.
  - `searchEngine.js`: Coordinator orchestrating unified multi-source lyric searches.
  - `search/`: Modular search engine sub-package:
    - `sanitizer.js`: Title/artist cleaning, bracket noise removal, dual-title/alias decomposition (`extractTitleAliases`).
    - `scoring.js`: Levenshtein string distance, multi-artist pairwise scoring (`splitArtists`), duration delta penalty, and candidate scoring.
    - `network.js`: Resilient fetch wrappers, timeout abort controllers, and error handling.
    - `providers/`: Provider-specific fetchers and parsers:
      - `lrclib.js`: LRCLIB API query adapter.
      - `netease.js`: NetEase Cloud Music search and raw LRC fetcher.
      - `kugou.js`: Two-tier KuGou search pipeline (keyword fast-path + fuzzy song search) and Base64 LRC decoder.
- **`src/content/`**: Content scripts injected into web players (`open.spotify.com`, `music.youtube.com`):
  - **Top-Level Controllers** (each a coordinator that imports from its sub-package):
    - `content.js`: Main observer, player state manager, and lifecycle coordinator.
    - `selectors.js`: Web player DOM query selectors & metadata extraction adapters (`getMetadata`).
    - `pipDrivers.js`: Picture-in-Picture window coordinator with per-mode bounds isolation and cross-monitor `devicePixelRatio` resize cooldowns. Delegates video PiP to `pip/videoPipDriver.js`.
    - `services.js`: Bridge layer coordinating lyric fetches, caching, and translations.
    - `ui.js`: UI manager coordinating floating badges, launchers, and controls.
    - `renderer.js`: Main 2D Canvas render loop coordinator and idle sleep manager.
    - `styles.css`: Stylesheet injected into Document PiP window.
    - `config.js`: Default configuration tokens (Sunset Cyan/Pink accents, per-mode PiP sizes), `BUILTIN_SKIN_PRESETS` allowlist, and 29-language browser locale detector.
    - `utils.js`: Math, color contrast, and XOR scrambler for `.fly` configuration files.
    - `mainWorldHook.js`: Page-level hook running in `MAIN` world (`document_start`) for audio element interception.
    - `inject.js`: Dynamic script injected into `MAIN` world for YouTube Music gapless & slider seeking.
  - **Modular Sub-packages**:
    - `pip/`:
      - `videoPipDriver.js`: Native Video PiP driver with hidden canvas stream, debounced `1:1` canvas aspect-ratio sync (`fl.syncVideoPipCanvasSize`), and audio synchronization latches.
    - `content/`:
      - `messageRouter.js`: Routes runtime messages between extension background/popup and content script.
      - `messageUtils.js`: IPC communication helpers, `fl.sendFireAndForget()`, and `250ms` Event Page wake-up retry.
      - `settingsReceiver.js`: Dynamic settings receiver updating live content runtime state on storage events.
      - `statsTracker.js`: Content-level session and performance telemetry tracking.
    - `services/`:
      - `lrcParser.js`: Robust synced LRC parser with multi-timestamp and millisecond precision support.
      - `lyricsCache.js`: In-memory and persistent LRU caching for track lyrics.
      - `metadataHelper.js`: Track signature generation, title alias matching, and fallback metadata recovery.
      - `overrideResolver.js`: User manual lyric override matching and cache synchronization.
      - `translator.js`: Multi-tier translation waterfall (Cache → Google Translate → MyMemory → NetEase community).
    - `ui/`:
      - `colorPalette.js`: Palette derivation, WCAG readability contrast calculations, and color filters.
      - `domBuilder.js`: DOM node generation for Document PiP controls and widgets.
      - `launcher.js`: Floating launcher button creation (Sunset Cyan-to-Pink gradient pill with 5-layer RGBA shadow transitions), positioning, and click triggers.
      - `paletteExtractor.js`: High-performance 4-Pass K-Means album art color clustering engine.
      - `skinSanitizer.js`: User CSS sanitizer (`https://fonts.googleapis.com/css2?...` `@import` allowlist) and metadata comment parser.
      - `skinDomBuilder.js`: Semantic Skin Mode Document PiP shell builder (zero `innerHTML`, Shuffle/Repeat/Like/Album, `A-`/`A+` zoom).
      - `skinLyricsRenderer.js`: Detached read-only DOM lyric renderer and auto-scroll manager for Skin Mode.
      - `skinManager.js`: Preset/custom CSS injection with empty-custom/broken-preset fallback guards (`resolveEffectiveSkin`, `applyPresetStylesheet`) and track card diff-updater (`.is-empty` cover handling).
    - `skins/`:
      - `skin-base.css`, `skin-template.css`: Minimal Skin Mode structural reset (including Eco-exempt `#sync-indicator.is-retrying .sync-spinner`) and self-documented user starter template.
      - `presets/*.css` & `assets/*.jpg`: 10 built-in presets (`cyberpunk`, `gta6`, `eink`, `arcade`, `retro-hifi`, `winamp-classic`, `frutiger-aero`, `walkman`, `lofi-rain`, `liquid-glass`) and compressed artwork.
    - `renderer/`:
      - `effects.js`: Visual effects, album blur backdrop, and Galaxy Mode floating particle system.
      - `layout.js`: Canvas layout calculations, dynamic line heights, and scroll coordinates.
      - `emptyStateQuotes.js`: Inspirational lyric quotes for idle/empty player states.
      - `pipBadge.js`: PiP indicator badges and floating status overlays.
      - `pipSync.js`: Audio playback synchronization, mute handling, diff-guarded Skin controls, and volume event latches.
      - `skinTick.js`: Skin Mode render tick coordinator, `< 180×220` small-window sleep, and Eco Mode idle/active pacing.
      - `textDrawer.js`: Canvas typography, active line glow, font scaling, and multi-layer rendering.
- **`src/popup/`**: Extension Action Popup:
  - `popup.html`, `popup.js`, `fonts.js`.
  - `css/`: Modular stylesheets:
    - `base.css`, `variables.css`: Base resets and CSS custom property token definitions.
    - `layout-base.css`, `layout-header.css`, `layout-footer.css`, `layout-toast.css`: Modular popup layout partials.
    - `galaxy-mesh.css`, `galaxy-picker.css`, `galaxy-theme.css`: Light frosted-glass Aurora Mode backdrop mesh, picker, and Sunset Default theme styles.
    - `lyrics-preview.css`, `lyrics-search.css`: Lyric panel, active highlight, and manual search modal styles.
    - `controls.css`: Barrel stylesheet aggregating all control components.
    - `controls-buttons.css`, `controls-inputs.css`, `controls-sliders.css`, `controls-toggles.css`, `controls-misc.css`, `controls-skins.css`, `controls-skins-drawer.css`: Component styles (including Window Mode, Skin Gallery, and Custom CSS drawer).
    - `controls-dev.css`: Developer tools panel styles (stripped in production builds).
    - `tour.css`: Onboarding tour overlay and spotlight styles.
  - `icons/`: 16 SVG icon masks (`album.svg`, `back.svg`, `brush.svg`, `bug.svg`, `coffee.svg`, `customize.svg`, `edit.svg`, `folder.svg`, `galaxy.svg`, `github.svg`, `global.svg`, `music.svg`, `recent.svg`, `settings.svg`, `sparkles.svg`, `system.svg`).
  - `js/`: Modular popup controllers:
    - `popup-constants.js`: Shared DOM IDs, storage keys, and constant tokens.
    - `popup-permissions.js`: Cross-browser on-demand host permission detector/prompter (`CORE_ORIGINS`, `COMMUNITY_ORIGINS`) for Firefox updates and debugging.
    - `popup-state.js`, `popup-mascot.js`, `popup-ui.js`, `popup-lyrics.js`, `popup-lyrics-search.js`: Shared DOM refs, CSP-safe SVG Pink "Flyre-chan" footer rating mascot, tab navigation (`Lyrics`, `Visuals`, `Style`, `Settings`, `System`), local navigation persistence, lyric handling, and manual search dialogs.
    - `popup-visuals.js`, `popup-visuals-colors.js`, `popup-visuals-fonts.js`: Visual styling, Sunset Frosted Glass / Aurora Mode controls, HSL palettes, typography, 2-way `Minimal | Skin Studio` sub-tabs, and symmetric Minimal/Skins lock.
    - `popup-skins.js`, `popup-skins-gallery.js`, `popup-skins-community.js`, `popup-skins-assets.js`: Skin Gallery (`Presets` & `Installed & Custom` with `N / 30` counter, full-gallery banner, search, A-Z sorting, lazy banners), GitHub Pages Community fetch, optional client-side WebP asset downscaling (`Smaller Skin Images`), and Custom CSS `.css` I/O (with `isCustomDraftOpen` empty-draft guard).
    - `popup-tour.js`, `popup-tour-steps.js`: Interactive multi-step onboarding tour with rounded spotlight cutouts and constrained-viewport bubble placement.
    - `popup-backup.js`, `popup-settings.js`, `popup-dev.js`, `presets.js`: Configuration sync, Window Mode `#pip-mode-select` dropdown (`Minimal` / `Skin` / `Borderless`), dev tools, and 24 Aurora presets across 4 frosted-glass categories (`sunset`, `ocean`, `pastel`, `minimal`).
- **`src/pages/`**: Onboarding (`welcome.html`/`.css`/`.js` with `musicSprout` click animation & permission banner), Synced Lyrics Editor (`editor.html`/`.css`/`.js`), Firefox `.fly` backup import helper (`import.html`/`.js`), Document PiP standalone page (`pip.html`/`pip.js` with fractional-DPI canvas scaling).
- **`tools/`**:
  - `build.js`: Cross-browser packaging pipeline generating production zip bundles in `dist/` with dev tools stripped.
  - `bump-version.js`: Atomic SemVer version bumping utility across Chromium, Firefox, active manifests, and tooling fallbacks.
  - `validate.js`: Zero-dependency cross-browser parity, manifest synchronization, and architectural safety auditor.
  - `benchmark/`: Automated accuracy testing suite (`src/cli.js`, `src/fetcher.js`, `src/engine/`, `src/reporter.js`).
  - `target.js`: Dev manifest switcher — copies `manifest.chrome.json` or `manifest.firefox.json` to `manifest.json`.
  - `update-fonts.js`: Node.js utility script to sync and refresh available Google Fonts.

---

## 3. Mandatory Development Guidelines

### A. Performance & Resource Conservation (Eco Mode)
- Always enforce FPS limits (`30 FPS` in Document PiP, `20 FPS` in Video PiP under Eco Mode).
- When lyrics are static or playback is paused, the rendering loop (`renderer.js`) MUST enter idle sleep (0 FPS redraws).

### B. DOM Selector Robustness & Web Player Intercepts
- Web player selectors reside exclusively in `src/content/selectors.js` with multi-pass fallback queries.
- Maintain DOM metadata fallback adapters (`getMetadata`) to recover original CJK/dual titles when MediaSession strips non-Latin text.

### C. State Synchronization & Inter-Process Messaging
- Standardize Chrome runtime messages using `{ type: 'MESSAGE_TYPE', payload: { ... } }`.
- Supported search/fetch messages: `UNIFIED_SEARCH`, `UNIFIED_AUTO_SEARCH`, `FETCH_LRCLIB`, `FETCH_NETEASE`, `FETCH_KUGOU`, `TRACK_EVENT`, `FOCUS_TAB`.
- Always respond asynchronously with `sendResponse()` and return `true` from `chrome.runtime.onMessage` listeners when fetching remote resources.
- Use event latches (e.g. `ignoreVideoVolumeEvent`) when syncing host player volume/mute states with PiP drivers.

### D. Lyric Parsing, CJK Romanization & Translation
- Multi-source lyric pipeline across LRCLIB, NetEase Cloud Music, and KuGou.
- Multi-artist scoring via `splitArtists` with cross-set pairwise Romaji similarity scoring.
- Multi-tier translation waterfall (`translator.js`): Cache → Google Translate → MyMemory → NetEase community.
- Transliteration pipeline for Japanese Kana/Kanji, Korean Hangul, and Mandarin Pinyin with Google Translate romanization (`dt=rm`) caching.
- Dual-title alias decomposition (`extractTitleAliases`) to cross-match Asian bracketed formats (`【】`, `「」`, `『』`).

### E. Skin Mode & Community Skin Repo Synchronization
- Whenever Skin Mode DOM classes (`skinDomBuilder.js`, `skinLyricsRenderer.js`), CSS variables (`skin-base.css`), sanitizer rules/limits (`skinSanitizer.js`), or community gallery URL/schema rules (`popup-skins-community.js`, `popup-constants.js`) change in the main extension:
  1. Update `src/content/skins/skin-template.css` in the main repository.
  2. Resolve the community skins repository path from `.agents/local/paths.md` (falling back to `../flying-lyrics-skins` → `Crlyzd/flying-lyrics-skins`), sync those changes to `skin-template.css` and `README.md`, and push or notify the user.

---

## 4. Hard-Line Modularity & Code Quality Rules

1. **Max File Size**: **500 lines hard ceiling** (Recommended limit: **≤ 400 lines**). Any file approaching 400 lines must be proactively modularized.
2. **Feature & Usage-Based Decomposition**: Decompositions must NEVER be arbitrary line splits (`part1.js`). Every submodule must represent a cohesive feature or usage domain.
3. **Max Function Size**: **50 lines hard ceiling** (Recommended limit: ≤ 35 lines).
4. **Max Nesting Depth**: **3 levels of indentation**. Deep nesting is forbidden; use early guard returns.
5. **Pure Functions & Clean Style**: Descriptive active-verb function names, strict `camelCase`, standard 4-space indentation, robust `try/catch` error handling, and zero dead code.

---

## 5. Mandatory Agent Operational Protocols

### A. `history.md` Project Memory & Mistake Tracking
- **Pre-Planning Check**: Before creating an implementation plan or making changes, the agent **MUST read [`history.md`](history.md)** to check existing project history and avoid recorded mistakes.
- **Change Logging (Gist Only)**: Every time code is changed, the agent must append a concise entry to `history.md` under `## Change History (Gist)` summarizing the target files and the gist of the modification.
- **Mistake Recording**: When the user provides corrective feedback (e.g. *"don't do this"*, *"this isn't what I expected"*, *"I never told you to do this"*), the agent **MUST** immediately append a new `[MISTAKE-XXX]` entry in `history.md` under `## Mistakes & Guardrails Registry` with Context, User Feedback, What Went Wrong, and the Permanent Prevention Rule.

### B. Grouped & Staged Git Commit Automation
When the user asks for a commit message or asks to commit changes:
1. **Inspect Status**: Run `git status -s` and inspect untracked/modified changes with `git diff`.
2. **Similarity Grouping**: Group files by logical category / layer based on their semantic relationship (e.g. UI/Styling, Content Script Hook, Search Engine, Build Tooling). Never lump unrelated changes across the entire repository into a single monolithic commit.
3. **Stage by Group**: Stage each group separately using `git add <file1> <file2> ...`.
4. **Two-Tier Commit Message Construction**:
   - **Line 1 / Specific items**: Detailed per-file/per-feature bullet points documenting exact changes.
   - **Broader description**: Concise overarching summary of the batch purpose at that specific time.
5. **Execute Commits**: Run the commit command directly (e.g., `git commit -m "<broad summary>" -m "<detailed file bullets>"`) so the user does not have to type it manually.
6. **Report**: Present the staged groups, commit hashes, and messages to the user for final review.

### C. Release Notes Generation Standard
When the user requests creating release notes:
1. **Artifact Destination Only**: **NEVER** write release notes in the project source folder (`src/`, root, `CHANGELOG.md`). **ALWAYS** write into a dedicated markdown artifact in `<appDataDir>\brain\<conversation-id>/release_notes_v<version>.md`.
2. **Formatting Prohibitions & Delta-Only Scope**:
   - **NEVER use `>` blockquotes** under any circumstances.
   - **Mandatory Browser Webstore Download Links**: **ALWAYS** include download links for all supported browser webstores (Chrome Web Store, Microsoft Edge Add-ons, and Firefox Add-ons) using the verified store URLs in `README.md`.
   - **Deduplication (Delta-Only)**: Inspect git history since the previous release tag (`git log <prev_tag>..HEAD --oneline`) and never include changes already covered in previous release notes or changelogs.
3. **Dual-Audience Tone**:
   - **Summary**: Write for casual / non-pro users using engaging README-style bullet points with feature icons (`🎵`, `✨`, `⚡`, etc.) highlighting everyday benefits in plain language (no internal file names or engineering jargon).
   - **Target & Detailed Changes**: Use strictly professional, objective technical language with **zero emojis** and no hype. More technical depth is preferred (internal APIs, state handling, DOM/injection mechanics, performance).
4. **Mandatory Format Template**:
   ```markdown
   # [Project] vX.Y.Z Release Notes

   ## Target
   [Target project, version/baseline tag, platforms, browsers, and scope]

   ## Summary
   [Casual/non-pro README-style overview with bullet points and feature icons]

   ## Download
   - [Chrome Web Store](https://chromewebstore.google.com/detail/ehjobcjhlmgmpaikciicipmlpknipikd)
   - [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/flying-lyrics-romanize-/ipcakmeelnooilncnjinnfjcodejbcoa)
   - [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/flying-lyrics/)

   ## Detailed Changes
   - [What changed and why it was made]
   - [Bug fixes, including root cause and technical resolution]
   - [Technical implementation details: internal APIs, state handling, performance]

   ### Covered Commits (`<prev_tag>..HEAD`)
   - `<hash>` — `<commit subject>`
   ```
