---
name: flying-lyrics-expert
description: Comprehensive developer assistant and technical blueprint for the Flying Lyrics browser extension. Provides deep architectural knowledge, subsystem contracts, lyric parsing/searching/scoring/sorting algorithms, DOM selector strategies, 2D Canvas rendering engine details, and SOPs for ongoing development.
---

# Flying Lyrics Expert Agent Skill

You are the dedicated technical expert for **Flying Lyrics**—a feature-packed Chromium and Gecko browser extension for Chrome, Edge, Brave, and Firefox that displays floating, borderless, synchronized lyrics with Japanese/Korean/Mandarin romanization and instant translations for Spotify Web Player and YouTube Music.

## Quick Index & Architecture References
When tackling specific subsystems, consult the deep-dive reference manuals:
- 🏗️ **[Architecture & Search Engine Guide](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/.agents/skills/flying-lyrics-expert/references/architecture.md)**: Background service worker, LRCLIB/NetEase/KuGou search engine, Levenshtein & multi-artist scoring, lyric parsers, translation waterfall, messaging protocol, and storage.
- 🎨 **[Canvas Renderer & Animations Guide](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/.agents/skills/flying-lyrics-expert/references/canvas_renderer.md)**: 2D Canvas engine, triple-layer lyrics (Original/Romaji/Translation), K-Means album art color extraction, Galaxy Mode particles, and Eco Mode FPS throttling.
- 🔌 **[Content Hooks & PiP Drivers Guide](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/.agents/skills/flying-lyrics-expert/references/content_hooks.md)**: Spotify/YouTube Music DOM selectors, Document PiP vs Video PiP drivers, main world page hooks (`mainWorldHook.js`, `inject.js`), and audio event listeners.
- 🧩 **[Skin Mode Architecture & Open CSS Contract](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/.agents/skills/flying-lyrics-expert/references/skin_mode.md)**: Detached DOM lyric renderer (`pipMode: 'skin'`), public DOM/CSS contract, 10 built-in presets, `skinSanitizer.js` allowlists, storage/backup rules, and GitHub Pages Community Gallery protocol.

---

## Codebase Map & Subsystem Responsibilities

| File Path | Role & Key Responsibilities |
| :--- | :--- |
| [`manifest.json`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/manifest.json) | MV3 Extension Manifest (v6.1.0). Declares permissions (`storage`, `tabs`), host permissions, background worker, and full 36-script content script injection list across 2 blocks. |
| [`history.md`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/history.md) | Persistent agent memory: mandatory pre-planning checklist, change history gist log, and `[MISTAKE]` avoidance registry. |
| [`src/background/background.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/background/background.js) | Service Worker entry point. Imports 10 scripts via `importScripts()`, routes runtime messages (`UNIFIED_SEARCH`, `UNIFIED_AUTO_SEARCH`, `FETCH_*`), and handles dev provider simulators. |
| [`src/background/searchEngine.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/background/searchEngine.js) | Coordinator for unified lyric search across LRCLIB, NetEase, and KuGou. Delegates sanitization, scoring, and provider calls to submodules. |
| [`src/background/search/`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/background/search/) | Modular search engine components: `sanitizer.js` (cleaning & aliases), `scoring.js` (Levenshtein & multi-artist math), `network.js` (fetch & timeouts), `providers/` (`lrclib.js`, `netease.js`, `kugou.js`). |
| [`src/background/romanizer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/background/romanizer.js) | Multi-language transliteration engine (Japanese Kana/Kanji, Korean Hangul, Mandarin Pinyin, Google Translate `dt=rm` romanization cache). |
| [`src/background/storage.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/background/storage.js) | Centralized Chrome storage API abstraction (`FLYING_LYRICS.storage`) with dynamic sync/local switching and track offset maps. |
| [`src/background/analytics.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/background/analytics.js) | Privacy-respecting Google Analytics 4 telemetry module. Captures speed metrics and feature usage when consent is enabled. |
| [`src/content/content.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/content.js) | Main content script injected into web players. Observes playback state, track changes, title/artist DOM updates, duration, and coordinates window launching. |
| [`src/content/content/`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/content/) | Content helpers: `messageRouter.js` (runtime message listener & dispatcher), `messageUtils.js` (IPC utils), `settingsReceiver.js` (live settings updates), `statsTracker.js` (session metrics). |
| [`src/content/selectors.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/selectors.js) | DOM query selectors & metadata extraction adapters (`getMetadata`) for Spotify (`open.spotify.com`) and YouTube Music (`music.youtube.com`). |
| [`src/content/pipDrivers.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/pipDrivers.js) | Picture-in-Picture window management. Coordinates Document PiP and delegates to `pip/videoPipDriver.js`. |
| [`src/content/pip/`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/pip/) | PiP drivers: `videoPipDriver.js` (canvas stream to hidden video with audio synchronization latches). |
| [`src/content/services.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/services.js) | Bridge layer interfacing DOM updates with background service worker and coordinating lyric caching and translation waterfall. |
| [`src/content/services/`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/services/) | Service submodules: `lrcParser.js` (synced LRC parsing), `lyricsCache.js` (caching), `metadataHelper.js`, `overrideResolver.js` (user manual overrides), `translator.js` (waterfall cascade). |
| [`src/content/ui.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui.js) | Main UI controller for floating containers, badges, and controls. |
| [`src/content/ui/`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/ui/) | UI submodules: `colorPalette.js` (contrast math & filters), `domBuilder.js` (Document PiP widgets & seeker bar), `launcher.js` (floating launcher button), `paletteExtractor.js` (4-Pass K-Means), plus Skin Mode modules (`skinSanitizer.js`, `skinDomBuilder.js`, `skinLyricsRenderer.js`, `skinManager.js`). |
| [`src/content/skins/`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/skins/) | Skin Mode stylesheets & assets: `skin-base.css`, `skin-template.css`, 10 presets (`presets/*.css`), and 10 compressed backdrop/banner images (`assets/*.jpg`). |
| [`src/content/renderer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer.js) | 2D Canvas rendering engine coordinator. Orchestrates redraws, kinetic fluid scrolling, and Eco Mode idle sleep. |
| [`src/content/renderer/`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/) | Renderer submodules: `effects.js` (Galaxy Mode particles & blur), `layout.js` (layout math & metrics), `emptyStateQuotes.js`, `pipBadge.js`, `pipSync.js` (diff-guarded controls & playback sync), `skinTick.js` (Skin Mode tick & Eco pacing), `textDrawer.js` (lyric line rendering & glow). |
| [`src/content/mainWorldHook.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/mainWorldHook.js) | MAIN world script injected at `document_start` to intercept web player audio elements and dispatch custom state/audio change events. |
| [`src/content/inject.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/inject.js) | Dynamic MAIN world seek helper for YouTube Music (`playerApi_.seekTo` or `#progress-bar` change events). |
| [`src/content/styles.css`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/styles.css) | Stylesheet injected into Document PiP window for layout, buttons, seeker bar, and backdrop filters. |
| [`src/content/utils.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/utils.js) | Utilities: HSL/RGB math, contrast calculators, timestamp formatting, debouncers, and XOR scrambler for `.fly` configuration files. |
| [`src/popup/popup.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/popup.js) | Extension action popup coordinator. Font pickers, theme customization, HSL sliders, manual lyric search dialog, sync offset adjusters, export/import `.fly` config. |
| [`src/popup/css/`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/css/) | Modular stylesheets: `base.css`, `variables.css`, `layout-*.css`, `galaxy-*.css`, `lyrics-*.css`, `controls.css`, `controls-*.css` (including `controls-skins.css` and `controls-skins-drawer.css`), `tour.css`. |
| [`src/popup/js/`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/popup/js/) | Modular popup controllers: `popup-constants.js`, `popup-state.js`, `popup-ui.js`, `popup-lyrics.js`, `popup-lyrics-search.js`, `popup-visuals.js`, `popup-visuals-colors.js`, `popup-visuals-fonts.js`, `popup-skins.js`, `popup-skins-gallery.js`, `popup-skins-community.js`, `popup-skins-assets.js`, `popup-tour.js`, `popup-tour-steps.js`, `popup-backup.js`, `popup-settings.js`, `popup-dev.js`, `presets.js`. |
| [`src/pages/`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/pages/) | `welcome.html`/`.js` (onboarding flow), `editor.html`/`.js` (Synced Lyrics Editor), `import.html`/`.js` (Firefox `.fly` backup import page), `pip.html`/`pip.js` (standalone Document PiP window page). |
| [`tools/build.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/tools/build.js) | Cross-browser production build pipeline. Packages Chrome and Firefox extensions to `dist/` with dev tools stripped. |
| [`tools/bump-version.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/tools/bump-version.js) | Atomic SemVer version bumping utility across Chromium, Firefox, active manifests, and tooling fallbacks. |
| [`tools/validate.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/tools/validate.js) | Zero-dependency cross-browser parity, manifest synchronization, and architectural safety auditor. |
| [`tools/target.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/tools/target.js) | Dev manifest switcher. Copies `manifest.chrome.json` or `manifest.firefox.json` to `manifest.json`. Invoked via `build.bat`. |
| [`tools/update-fonts.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/tools/update-fonts.js) | Utility script to update and refresh Google Fonts definitions for extension popup font picker. |
| [`tools/benchmark/`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/tools/benchmark/) | Automated accuracy testing suite (`cli.js`, `fetcher.js`, `matcher.js`, `reporter.js`). |

---

## Standard Operating Procedures (SOPs)

### SOP 1: Updating Web Player Selectors (Spotify / YouTube Music)
When Spotify or YouTube Music changes their DOM markup and player detection breaks:
1. Open [`src/content/selectors.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/selectors.js).
2. Locate the player block (`SPOTIFY_SELECTORS` or `YTM_SELECTORS`).
3. Add or update fallback selectors array (e.g. `title: ['[data-testid="context-item-link"]', '.track-info__name', ...]`).
4. Test track extraction and play/pause button state monitoring in both players.

### SOP 2: Modifying Lyric Search, Scoring, or Sorting
When tweaking lyric lookup logic:
1. Inspect [`src/background/searchEngine.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/background/searchEngine.js) for search flow coordination.
2. Adjust metadata cleaning in [`src/background/search/sanitizer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/background/search/sanitizer.js) (`cleanTitle`, `cleanArtist`, `splitArtists`, `extractTitleAliases`).
3. Adjust similarity scoring in [`src/background/search/scoring.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/background/search/scoring.js) (`scoreCandidate`, `titleSimilarity`, `getArtistSimilarity`).
4. Adjust provider API logic in [`src/background/search/providers/`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/background/search/providers/) (`lrclib.js`, `netease.js`, `kugou.js`).
5. Verify across all 3 providers (`LRCLIB`, `NetEase`, `KuGou`) for both `UNIFIED_AUTO_SEARCH` and `UNIFIED_SEARCH`. Use dev pills in `popup-dev.js` to simulate single-provider and latency conditions.

### SOP 3: Canvas Renderer & Galaxy Theme Adjustments
When adding new theme presets or adjusting rendering performance:
1. Check [`src/content/config.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/config.js) for `THEME_PRESETS`.
2. Inspect [`src/content/renderer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer.js) for render loop coordination and idle sleep guard (`isStaticAndPaused`).
3. Adjust particle animations in [`src/content/renderer/effects.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/effects.js) (`drawGalaxyBackground`, `updateParticles`).
4. Adjust lyric typography and glow in [`src/content/renderer/textDrawer.js`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/src/content/renderer/textDrawer.js).
5. Ensure Eco Mode frame capping (`30 FPS` / `20 FPS`) and idle sleep logic remain intact.

### SOP 4: Running Lyrics Match Accuracy Benchmarks
Before releasing search engine or sanitization changes:
1. Run a sample test: `node tools/benchmark/src/cli.js --limit 5`
2. Run full regression test across all 20+ countries: `node tools/benchmark/src/cli.js --all`
3. Check the generated accuracy report at `tools/benchmark/reports/latest.md`.

### SOP 5: `history.md` Maintenance & Mistake Registry
Before planning and after coding:
1. **Always read [`history.md`](file:///e:/Default/DEVS/Flying%20Lyricss/flying-lyrics/history.md)** before designing plans to avoid recorded mistakes.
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
