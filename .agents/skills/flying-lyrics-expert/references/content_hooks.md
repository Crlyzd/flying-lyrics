# Content Script, DOM Selectors & Picture-in-Picture Drivers

This document details web player DOM integration ([`src/content/content.js`](../../../../src/content/content.js)), player selectors ([`src/content/selectors.js`](../../../../src/content/selectors.js)), Picture-in-Picture window management ([`src/content/pipDrivers.js`](../../../../src/content/pipDrivers.js)), and main world page hooks in **Flying Lyrics**.

---

## 1. Web Player Interception Architecture

Flying Lyrics hooks into two primary streaming web players: **Spotify Web Player** (`open.spotify.com`) and **YouTube Music** (`music.youtube.com`).

```
┌────────────────────────────────────────────────────────────────────────┐
 │                     Web Player Page (Main World)                       │
 │  ┌────────────────────────┐         ┌──────────────────────────────┐  │
 │  │ Spotify / YTM DOM      │         │ mainWorldHook.js             │  │
 │  │ Audio Element / State  │         │ Intercepts internal player   │  │
 │  └───────────┬────────────┘         └──────────────┬───────────────┘  │
 └──────────────┼─────────────────────────────────────┼──────────────────┘
                │ window.postMessage                  │ CustomEvent
                ▼                                     ▼
 ┌────────────────────────────────────────────────────────────────────────┐
 │                     Content Script (Isolated World)                    │
 │  ┌──────────────────────────────────────────────────────────────────┐  │
 │  │ content.js (DOM MutationObserver & State Manager)                │  │
 │  │ messageRouter.js (IPC Message Dispatcher)                        │  │
 │  │ settingsReceiver.js (Live Dynamic Settings Receiver)             │  │
 │  │ statsTracker.js (Content Session Telemetry)                      │  │
 │  └──────────────────────────────┬───────────────────────────────────┘  │
 └─────────────────────────────────┼──────────────────────────────────────┘
                                   │
                                   ▼
                   ┌──────────────────────────────┐
                   │ Document / Video PiP Drivers │
                   │  (pipDrivers.js, videoPip)   │
                   └──────────────────────────────┘
```

---

## 2. Web Player Selectors (`src/content/selectors.js`)

Because web app class names change during updates, `selectors.js` uses **multi-pass query arrays** with fallback choices:

### Spotify Selectors & Adapters (`SPOTIFY_SELECTORS`, `fl.adapters.spotify`)
- **Track Title**: `['[data-testid="context-item-info-title"]', '.track-info__name', '[data-testid="now-playing-widget"] a']`
- **Artist Name**: `['[data-testid="context-item-info-subtitles"]', '.track-info__artists', '[data-testid="now-playing-widget"] span']`
- **Album Cover**: `['[data-testid="cover-art-image"]', '.now-playing__cover-art img', 'img.cover-art-image']`
- **Play/Pause Button**: `['[data-testid="control-button-playpause"]', 'button.spoticon-play-16', 'button.spoticon-pause-16']`
- **Progress Bar / Time**: Reads HTML5 `<audio>` element current time or scrub bar `aria-valuenow`.
- **DOM Metadata Extractor (`getMetadata`)**: Reads raw text nodes directly from player widget DOM to preserve native CJK characters and dual titles before MediaSession formatting.
- **Audio Element Detection & Mute Sync**: `getSpotifyMedia()` prioritizes `<audio>` tags to avoid muted background video canvas loops, syncing mute states via `ignoreVideoVolumeEvent` latch to prevent mute toggle feedback loops.

### YouTube Music Selectors & Adapters (`YTM_SELECTORS`, `fl.adapters.ytmusic`)
- **Track Title**: `['yt-formatted-string.title.style-scope.ytmusic-player-bar', '.ytmusic-player-bar.title']`
- **Artist Name**: `['span.subtitle.style-scope.ytmusic-player-bar a', '.ytmusic-player-bar.subtitle']`
- **Album Cover**: `['img.image.style-scope.ytmusic-player-bar', '.ytmusic-player-bar img']`
- **Play/Pause Button**: `['#play-pause-button', 'tp-yt-paper-icon-button#play-pause-button']`
- **DOM Metadata Extractor (`getMetadata`)**: Reads title and subtitle runs directly from the player bar custom elements.

---

## 3. Picture-in-Picture Drivers (`src/content/pipDrivers.js` & `src/content/pip/videoPipDriver.js`)

Flying Lyrics offers two distinct overlay modes:

### Mode A: Document Picture-in-Picture (`documentPictureInPicture` API)
- Creates a floating browser window containing full HTML DOM capability, custom CSS styles, canvas elements, and interactive control buttons (`Minimal` and `Skin` modes).
- Window lifecycle managed by `documentPictureInPicture.requestWindow({ width, height })` with isolated per-mode saved dimensions (`lastPipWidth/Height`, `lastSkinPipWidth/Height`) and a `1000ms` cross-monitor `devicePixelRatio` resize cooldown in `attachPipResizeWatcher()`.
- Listens to `pagehide` event on window closure to cleanly detach canvas animation frames and observers.

### Mode B: Borderless Video Picture-in-Picture (Native Video PiP via `src/content/pip/videoPipDriver.js`)
- For users who prefer a borderless overlay without OS window titlebars.
- **Mechanism**:
  1. Renders lyrics onto a hidden `<canvas>` element locked to a debounced (`180ms`) `1:1` square buffer via `fl.syncVideoPipCanvasSize()` to prevent browser self-resizing from Eco Mode or DPI jitter.
  2. Captures a live media stream from the canvas via `canvas.captureStream(30)`.
  3. Assigns the stream to a hidden HTML5 `<video>` element (`video.srcObject = stream`).
  4. Triggers native Video PiP via `video.requestPictureInPicture()`.
  5. Intercepts native PiP action buttons (Play, Pause, Next, Prev) using `navigator.mediaSession.setActionHandler`.

### Launcher Pill (`src/content/ui/launcher.js`)
- Injects `#pip-trigger` into Spotify's player bar or YouTube Music's top-right corner as a Sunset Cyan-to-Pink gradient pill (`#22d3ee → #f472b6`) with 5-layer RGBA shadow transitions and `btn._cancelPulse` cleanup.

---

## 4. Main World Hooks (`mainWorldHook.js` & `inject.js`)

Web player internals and gapless player engines often live inside framework scopes unreachable by the extension's `ISOLATED` world. Two scripts bridge this gap in the `MAIN` world:

### A. Lifecycle & Audio Observer (`src/content/mainWorldHook.js`)
- Declared in `manifest.json` with `"world": "MAIN"`, injected at `document_start`.
- Directly inspects internal web player JS objects when standard DOM queries are insufficient.
- Dispatches custom DOM events (`flyingLyricsAudioChange`, `flyingLyricsStateChange`) to communicate state back to the isolated content script (`content.js`).

### B. YouTube Music Gapless Seek Bridge (`src/content/inject.js`)
- Declared as a `web_accessible_resource` and injected dynamically by `ui.js` onto `document.head` with a `data-percent` attribute when seeking on YouTube Music.
- **Dual-Approach Seek Strategy**:
  1. **Application-Layer API**: Accesses `ytmusic-player-bar.playerApi_.seekTo(percent * duration, true)` for precise, gapless track seeking without breaking player state.
  2. **Polymer Slider Simulation**: If the API is unavailable, sets `#progress-bar.ytmusic-player-bar.value` and dispatches `new CustomEvent('change', { bubbles: true })` to trigger Polymer framework two-way data binding updates natively.
- Removes itself from the DOM after execution.
