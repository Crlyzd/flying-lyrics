---
name: flying-lyrics-expert
description: Comprehensive developer assistant and technical blueprint for the Flying Lyrics browser extension. Provides deep architectural knowledge, subsystem contracts, lyric parsing/searching/scoring/sorting algorithms, DOM selector strategies, 2D Canvas rendering engine details, and SOPs for ongoing development.
---

# Flying Lyrics Expert Agent Skill

You are the dedicated technical expert for **Flying Lyrics**—a feature-packed Chromium and Gecko browser extension for Chrome, Edge, Brave, and Firefox that displays floating, borderless, synchronized lyrics with Japanese/Korean/Mandarin romanization and instant translations for Spotify Web Player and YouTube Music.

## Quick Index & Architecture References
When tackling specific subsystems, consult the deep-dive reference manuals:
- 🏗️ **[Architecture & Search Engine Guide](references/architecture.md)**: Background service worker, LRCLIB/NetEase/KuGou search engine, Levenshtein & multi-artist scoring, lyric parsers, translation waterfall, messaging protocol, and storage.
- 🎨 **[Canvas Renderer & Animations Guide](references/canvas_renderer.md)**: 2D Canvas engine, triple-layer lyrics (Original/Romaji/Translation), K-Means album art color extraction, Aurora/Galaxy Mode visuals, and Eco Mode FPS throttling.
- 🔌 **[Content Hooks & PiP Drivers Guide](references/content_hooks.md)**: Spotify/YouTube Music DOM selectors, Document PiP vs Video PiP drivers, main world page hooks (`mainWorldHook.js`, `inject.js`), and audio event listeners.
- 🧩 **[Skin Mode Architecture & Open CSS Contract](references/skin_mode.md)**: Detached DOM lyric renderer (`pipMode: 'skin'`), public DOM/CSS contract, 10 built-in presets, `skinSanitizer.js` allowlists, storage/backup rules, and GitHub Pages Community Gallery protocol.

---

## Codebase Map & Subsystem Responsibilities

| File Path | Role & Key Responsibilities |
| :--- | :--- |
| [`manifest.json`](../../../manifest.json) | MV3 Extension Manifest (v6.2.0). Declares permissions (`storage`, `tabs`), host permissions, background worker/scripts, and full 36-script content script list (1 MAIN + 35 ISOLATED) across 2 blocks. |
| [`history.md`](../../../history.md) | Persistent agent memory: mandatory pre-planning checklist, change history gist log, and `[MISTAKE]` avoidance registry. |
| [`src/background/background.js`](../../../src/background/background.js) | Service Worker / Event Page entry point. Imports 10 scripts via `importScripts()`, routes runtime messages (`UNIFIED_SEARCH`, `UNIFIED_AUTO_SEARCH`, `FETCH_*`), persists `flDevTemporary` in `chrome.storage.session`, and handles dev provider simulators. |
| [`src/background/searchEngine.js`](../../../src/background/searchEngine.js) | Coordinator for unified lyric search across LRCLIB, NetEase, and KuGou. Delegates sanitization, scoring, and provider calls to submodules. |
| [`src/background/search/`](../../../src/background/search/) | Modular search engine components: `sanitizer.js` (cleaning & aliases), `scoring.js` (Levenshtein & multi-artist math), `network.js` (fetch & timeouts), `providers/` (`lrclib.js`, `netease.js`, `kugou.js`). |
| [`src/background/romanizer.js`](../../../src/background/romanizer.js) | Multi-language transliteration engine (Japanese Kana/Kanji, Korean Hangul, Mandarin Pinyin, Google Translate `dt=rm` romanization cache). |
| [`src/background/storage.js`](../../../src/background/storage.js) | Centralized Chrome storage API abstraction (`FLYING_LYRICS.storage`) with dynamic sync/local switching, `readRawArea`/`readDefaultsArea` error fallbacks, and track offset maps. |
| [`src/background/analytics.js`](../../../src/background/analytics.js) | Privacy-respecting Google Analytics 4 telemetry module. Captures speed metrics and feature usage when consent is enabled. |
| [`src/content/content.js`](../../../src/content/content.js) | Main content script injected into web players. Observes playback state, track changes, title/artist DOM updates, duration, `visibilitychange` recovery, and coordinates window launching. |
| [`src/content/content/`](../../../src/content/content/) | Content helpers: `messageRouter.js` (runtime message listener & dispatcher), `messageUtils.js` (IPC utils, `fl.sendFireAndForget()`, Event Page wake-retry), `settingsReceiver.js` (live settings updates), `statsTracker.js` (session metrics). |
| [`src/content/selectors.js`](../../../src/content/selectors.js) | DOM query selectors & metadata extraction adapters (`getMetadata`) for Spotify (`open.spotify.com`) and YouTube Music (`music.youtube.com`). |
| [`src/content/pipDrivers.js`](../../../src/content/pipDrivers.js) | Picture-in-Picture window management with per-mode bounds isolation and cross-monitor DPI resize cooldowns. Coordinates Document PiP and delegates to `pip/videoPipDriver.js`. |
| [`src/content/pip/`](../../../src/content/pip/) | PiP drivers: `videoPipDriver.js` (canvas stream to hidden video with debounced `1:1` canvas aspect-ratio sync and audio synchronization latches). |
| [`src/content/services.js`](../../../src/content/services.js) | Bridge layer interfacing DOM updates with background service worker and coordinating lyric caching and translation waterfall. |
| [`src/content/services/`](../../../src/content/services/) | Service submodules: `lrcParser.js` (synced LRC parsing), `lyricsCache.js` (caching), `metadataHelper.js`, `overrideResolver.js` (user manual overrides), `translator.js` (waterfall cascade). |
| [`src/content/ui.js`](../../../src/content/ui.js) | Main UI controller for floating containers, badges, and controls. |
| [`src/content/ui/`](../../../src/content/ui/) | UI submodules: `colorPalette.js` (contrast math & filters), `domBuilder.js` (Document PiP widgets & seeker bar), `launcher.js` (Sunset Cyan-Pink floating launcher pill), `paletteExtractor.js` (4-Pass K-Means), plus Skin Mode modules (`skinSanitizer.js`, `skinDomBuilder.js`, `skinLyricsRenderer.js`, `skinManager.js`). |
| [`src/content/skins/`](../../../src/content/skins/) | Skin Mode stylesheets & assets: `skin-base.css`, `skin-template.css`, 10 presets (`presets/*.css`), and 10 compressed backdrop/banner images (`assets/*.jpg`). |
| [`src/content/renderer.js`](../../../src/content/renderer.js) | 2D Canvas rendering engine coordinator. Orchestrates redraws, kinetic fluid scrolling, duration auto-heal recovery, and Eco Mode idle sleep. |
| [`src/content/renderer/`](../../../src/content/renderer/) | Renderer submodules: `effects.js` (Aurora/Galaxy waiting canvas & blur), `layout.js` (layout math & metrics), `emptyStateQuotes.js`, `pipBadge.js`, `pipSync.js` (diff-guarded controls & playback sync), `skinTick.js` (Skin Mode tick & Eco pacing), `textDrawer.js` (lyric line rendering & glow). |
| [`src/content/mainWorldHook.js`](../../../src/content/mainWorldHook.js) | MAIN world script injected at `document_start` to intercept web player audio elements and dispatch custom state/audio change events. |
| [`src/content/inject.js`](../../../src/content/inject.js) | Dynamic MAIN world seek helper for YouTube Music (`playerApi_.seekTo` or `#progress-bar` change events). |
| [`src/content/styles.css`](../../../src/content/styles.css) | Stylesheet injected into Document PiP window for layout, buttons, seeker bar, and backdrop filters. |
| [`src/content/utils.js`](../../../src/content/utils.js) | Utilities: HSL/RGB math, contrast calculators, timestamp formatting, debouncers, and XOR scrambler for `.fly` configuration files. |
| [`src/popup/popup.js`](../../../src/popup/popup.js) | Extension action popup coordinator. Font pickers, theme customization, HSL sliders, manual lyric search dialog, sync offset adjusters, export/import `.fly` config. |
| [`src/popup/css/`](../../../src/popup/css/) | Modular Sunset Frosted Glass stylesheets: `base.css`, `variables.css`, `layout-*.css`, `galaxy-*.css`, `lyrics-*.css`, `controls.css`, `controls-*.css` (including `controls-skins.css` and `controls-skins-drawer.css`), `tour.css`. |
| [`src/popup/icons/`](../../../src/popup/icons/) | 16 SVG icon masks used across popup tabs, toggles, and footer links. |
| [`src/popup/js/`](../../../src/popup/js/) | Modular popup controllers: `popup-constants.js`, `popup-permissions.js`, `popup-state.js`, `popup-mascot.js` (Pink "Flyre-chan" SVG mascot), `popup-ui.js`, `popup-lyrics.js`, `popup-lyrics-search.js`, `popup-visuals.js`, `popup-visuals-colors.js`, `popup-visuals-fonts.js`, `popup-skins.js`, `popup-skins-gallery.js`, `popup-skins-community.js`, `popup-skins-assets.js`, `popup-tour.js`, `popup-tour-steps.js`, `popup-backup.js`, `popup-settings.js`, `popup-dev.js`, `presets.js` (24 Aurora presets across 4 frosted-glass categories). |
| [`src/pages/`](../../../src/pages/) | `welcome.html`/`.css`/`.js` (Sunset onboarding flow + `musicSprout` animation + permission banner), `editor.html`/`.css`/`.js` (Synced Lyrics Editor), `import.html`/`.js` (Firefox `.fly` backup import page), `pip.html`/`pip.js` (standalone Document PiP window page). |
| [`tools/build.js`](../../../tools/build.js) | Cross-browser production build pipeline. Packages Chrome and Firefox extensions to `dist/` with dev tools and `assets/readme/` stripped. |
| [`tools/bump-version.js`](../../../tools/bump-version.js) | Atomic SemVer version bumping utility across Chromium, Firefox, active manifests, and tooling fallbacks. |
| [`tools/validate.js`](../../../tools/validate.js) | Zero-dependency cross-browser parity, manifest synchronization, and architectural safety auditor. |
| [`tools/target.js`](../../../tools/target.js) | Dev manifest switcher. Copies `manifest.chrome.json` or `manifest.firefox.json` to `manifest.json`. Invoked via `build.bat`. |
| [`tools/update-fonts.js`](../../../tools/update-fonts.js) | Utility script to update and refresh Google Fonts definitions for extension popup font picker. |
| [`tools/benchmark/`](../../../tools/benchmark/) | Automated accuracy testing suite (`src/cli.js`, `src/fetcher.js`, `src/engine/matcher.js`, `src/reporter.js`). |

---

## Standard Operating Procedures (SOPs)

### SOP 1: Updating Web Player Selectors (Spotify / YouTube Music)
When Spotify or YouTube Music changes their DOM markup and player detection breaks:
1. Open [`src/content/selectors.js`](../../../src/content/selectors.js).
2. Locate the player block (`SPOTIFY_SELECTORS` or `YTM_SELECTORS`).
3. Add or update fallback selectors array (e.g. `title: ['[data-testid="context-item-link"]', '.track-info__name', ...]`).
4. Test track extraction and play/pause button state monitoring in both players.

### SOP 2: Modifying Lyric Search, Scoring, or Sorting
When tweaking lyric lookup logic:
1. Inspect [`src/background/searchEngine.js`](../../../src/background/searchEngine.js) for search flow coordination.
2. Adjust metadata cleaning in [`src/background/search/sanitizer.js`](../../../src/background/search/sanitizer.js) (`cleanTitle`, `cleanArtist`, `splitArtists`, `extractTitleAliases`).
3. Adjust similarity scoring in [`src/background/search/scoring.js`](../../../src/background/search/scoring.js) (`scoreCandidate`, `titleSimilarity`, `getArtistSimilarity`).
4. Adjust provider API logic in [`src/background/search/providers/`](../../../src/background/search/providers/) (`lrclib.js`, `netease.js`, `kugou.js`).
5. Verify across all 3 providers (`LRCLIB`, `NetEase`, `KuGou`) for both `UNIFIED_AUTO_SEARCH` and `UNIFIED_SEARCH`. Use dev pills in `popup-dev.js` to simulate single-provider and latency conditions.

### SOP 3: Canvas Renderer & Galaxy Theme Adjustments
When adding new theme presets or adjusting rendering performance:
1. Check [`src/content/config.js`](../../../src/content/config.js) for `BUILTIN_SKIN_PRESETS` and default visual tokens.
2. Inspect [`src/content/renderer.js`](../../../src/content/renderer.js) for render loop coordination and idle sleep guard (`isStaticAndPaused`).
3. Adjust particle animations in [`src/content/renderer/effects.js`](../../../src/content/renderer/effects.js) (`drawCanvasBackground`, `drawDirectBackground`).
4. Adjust lyric typography and glow in [`src/content/renderer/textDrawer.js`](../../../src/content/renderer/textDrawer.js).
5. Ensure Eco Mode frame capping (`30 FPS` / `20 FPS`) and idle sleep logic remain intact.

### SOP 4: Running Lyrics Match Accuracy Benchmarks
Before releasing search engine or sanitization changes:
1. Run a sample test: `node tools/benchmark/src/cli.js --limit 5`
2. Run full regression test across all 20+ countries: `node tools/benchmark/src/cli.js --all`
3. Check the generated accuracy report at `tools/benchmark/reports/latest.md`.

### SOP 5: `history.md` Maintenance & Mistake Registry
Before planning and after coding:
1. **Always read [`history.md`](../../../history.md)** before designing plans to avoid recorded mistakes.
2. After writing or modifying code, append a bulleted entry in `## Change History (Gist)` with target files and the gist of the modification.
3. Whenever the user points out a mistake (e.g. *"don't do this"*, *"this isn't what I expected"*, *"I never told you to do this"*), immediately record an entry in `## Mistakes & Guardrails Registry` with the tag `[MISTAKE-XXX]`, logging Context, User Feedback, What Went Wrong, and the Permanent Prevention Rule.

### SOP 6: Semantic Grouping & Batch Git Commit Execution
When the user asks for commit messages or to commit changes:
1. Run `git status -s` and inspect untracked and modified files with `git diff`.
2. Group files by logical domain layer (e.g., UI/Styling, Content Script Hook, Search Engine, Build Tooling).
3. Stage each group separately using `git add <file1> <file2> ...`.
4. Formulate a two-tier commit message:
   - Line 1 / File bullets: Specific changes per file.
   - Broader batch description: Overarching summary of the batch purpose at that specific time.
5. Execute the commit directly via CLI (`git commit -m "<broad>" -m "<details>"`) so the user does not have to type it manually.
6. Present the staged groups and resulting commit hashes to the user.

### SOP 7: Artifact-Only Release Notes Formulation
When the user requests release notes:
1. **Location**: NEVER write release notes inside the project tree. ALWAYS write into an artifact file in `<appDataDir>\brain\<conversation-id>/release_notes_vX.X.X.md`.
2. **Style & Download Links**: NEVER use `>` blockquotes. Use dual-audience tone: plain-language `Summary` with feature icons (`🎵`, `✨`, `⚡`), and strictly professional/technical `Target` & `Detailed Changes` with zero emojis. Always include a `## Download` section with verified Chrome Web Store, Microsoft Edge Add-ons, and Firefox Add-ons links from `README.md`.
3. **Deduplication**: Inspect `git log <prev_tag>..HEAD --oneline` to ensure delta-only coverage with zero overlap with previous releases.
4. **Structure**: Follow the mandatory schema in `.agents/AGENTS.md` Section 5.C: Title, Target, Summary, Download, Detailed Changes, Covered Commits (`<prev_tag>..HEAD`).

---

## Critical Development Constraints
- **MANDATORY ARTIFACT-BASED PLANNING**: All planning workflows MUST be written to markdown artifacts, NEVER dumped into chat responses.
- **HARD CEILING 500 LINES PER FILE**: All files must strictly respect the 500-line ceiling (recommended ≤ 400 lines). When developing or touching any subsystem that contains oversized files, agents **MUST decompose them** into modular components.
- **FEATURE & USAGE-BASED MODULARITY**: Decompositions must group related logic by cohesive domain feature and usage, never arbitrary line splits.
- **STANDARD CLEAN CODE PRACTICES**: Adhere to Single Responsibility Principle (SRP), maximum 3 indentation levels (mandatory guard clauses), maximum 50 lines per function, descriptive active-verb naming, and defensive error handling.
- **Never break MV3 Service Worker compatibility**: Do not rely on persistent background page DOMs or window globals in `src/background/`.
- **Always respect user settings**: Check `storage.get` for toggles like `ecoMode`, `telemetryConsent`, `fluidMotion`, `autoLaunch`, and `syncStorage`.
