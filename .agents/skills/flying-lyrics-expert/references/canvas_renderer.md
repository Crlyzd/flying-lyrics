# 2D Canvas Renderer, K-Means Color Algorithm & Animations

This document details the high-performance 2D Canvas rendering engine ([`src/content/renderer.js`](../../../../src/content/renderer.js) and its sub-modules in `src/content/renderer/`), triple-layer lyric typography ([`textDrawer.js`](../../../../src/content/renderer/textDrawer.js)), kinetic fluid layout ([`layout.js`](../../../../src/content/renderer/layout.js)), K-Means color derivation ([`src/content/ui/paletteExtractor.js`](../../../../src/content/ui/paletteExtractor.js) & [`src/content/ui/colorPalette.js`](../../../../src/content/ui/colorPalette.js)), Aurora/Galaxy backdrop animations ([`effects.js`](../../../../src/content/renderer/effects.js)), and performance throttling mechanisms in **Flying Lyrics**.

---

## 1. Canvas 2D Rendering Engine Overview

The floating lyric window is rendered using an offscreen/onscreen 2D Canvas pipeline optimized for frame-rate independence and ultra-low CPU utilization, coordinated by `renderer.js` and modularized across specialized sub-packages:
- `renderer/layout.js`: Calculates line dimensions, padding, wrap boundaries, and kinetic scroll offsets.
- `renderer/textDrawer.js`: Renders individual lyric lines with active aura glows, custom fonts, and drop shadows.
- `renderer/effects.js`: Renders dynamic galaxy blobs, star twinkle systems, and album background blur.
- `renderer/pipBadge.js`, `renderer/emptyStateQuotes.js`, & `renderer/pipSync.js`: Manages overlay status badges, rotating waiting quotes, and audio/volume synchronization (while `renderer/skinTick.js` coordinates Skin Mode's detached DOM tick).

### Rendering Architecture
```
 ┌───────────────────────────────────────────────────────────┐
 │                      Main Render Loop                     │
 │              (requestAnimationFrame / FPS Limit)         │
 └─────────────────────────────┬─────────────────────────────┘
                               │
       ┌───────────────────────┴───────────────────────┐
       ▼                                               ▼
┌──────────────┐                               ┌──────────────┐
│  Background  │                               │ Triple-Layer │
│    Pass      │                               │ Lyrics Pass  │
└──────┬───────┘                               └──────┬───────┘
       │                                              │
       ├─ Album Cover (Fill/Center/Repeat)            ├─ Original Line
       ├─ Blur & Darkness Layer                        ├─ Romanization Line
       └─ Galaxy Mode (Blobs, Sparkles, Stars)        └─ Translation Line
```

---

## 2. Triple-Layer Lyric Display Pipeline

Each line of synced/unsynced lyrics is rendered with up to 3 distinct text layers:
1. **Original Lyric Layer**: The primary text (e.g. Japanese Kanji, Korean Hangul, English).
2. **Romanization Layer**: Transliterated text (e.g. Romaji / Pinyin / Revised Romanization) placed above or below the original text.
3. **Translation Layer**: Translated text in the user's browser language.

### Active Line Focus & Kinetic Fluid Easing
- **Active Line Glow & Aura**: The currently active line rendered at $100\%$ opacity with active text color, optional glowing shadow (`shadowBlur`), and scaled font size. Inactive lines fade out gradually based on distance from the active line.
- **Cinematic Scroll Easing (Fluid Motion)**: Smooth kinetic scrolling between lines using frame-delta easing:
  $$Y_{\text{current}} = Y_{\text{current}} + (Y_{\text{target}} - Y_{\text{current}}) \times (1 - e^{-\lambda \cdot \Delta t})$$
- **Large Jump Teleportation**: If the timing offset jumps drastically (e.g. user seeking across the song), the renderer teleports to $Y_{\text{target}} - 40\text{px}$ instantly before easing in, preventing lag spikes.

---

## 3. Custom K-Means Album Art Color Extraction (`src/content/ui/paletteExtractor.js`)

Instead of relying on heavy external color extraction libraries, Flying Lyrics implements a lightweight, custom **4-Pass K-Means Color Algorithm**:

```
[ Album Art Image ] ──► Downsample Image to 128x128 Canvas ──► Extract RGB Pixel Array
                                                                       │
                                                                       ▼
                                                          4-Pass K-Means Clustering
                                                          (Initialize 5 Centroids)
                                                                       │
                                                                       ▼
                                                          Calculate Color Dominance,
                                                          Saturation & Luminance Scores
                                                                       │
                                                                       ▼
                                                          Select Primary Accent & Dark
                                                          Background Palette Pair
```

### Color Extraction Steps
1. **Downsampling**: Renders album art onto a mini $64 \times 64$ canvas to keep pixel processing under 1ms.
2. **K-Means Clustering**: Clusters pixel colors into $K=5$ centroids over 4 iterative passes.
3. **Palette Scoring**: Evaluates candidate centroids based on:
   - **Population Count**: Number of pixels assigned to the cluster.
   - **Saturation Threshold**: Prefers vibrant colors over muddy grays.
   - **Luminance Guardrails**: Avoids pure white or pitch black for primary UI accents.
4. **Adaptive Text Contrast**: Calculates WCAG background luminance:
   $$L = 0.2126 R + 0.7152 G + 0.0722 B$$
   Dynamically adjusts UI button contrast, seeker bar colors, and text shadows to ensure optimal legibility.

---

## 4. Aurora / Galaxy Mode & Waiting Backdrop

- **Popup UI (`Aurora Mode`, `galaxyMode` key)**: Defaults to `false` (Sunset Frosted Glass light theme). When enabled in the **Style** tab, renders an animated luminous pearl-sky watercolor mesh with 24 Aurora presets across 4 frosted-glass categories (`Sunset & Sky`, `Ocean & Breeze`, `Pastel & Floral`, `Clean & Minimal` in `presets.js`) and custom HSL sliders.
- **Canvas Waiting Backdrop (`effects.js`)**: Renders 3 smoothly oscillating radial gradient spheres (`#060a0f` base) and up to 25 twinkling sparkles (8 in Eco Mode) with cross-flare stars using Canvas `ctx.arc()` and `ctx.lineTo()`.
- **Fractional-DPI Standalone Window (`pip.js`)**: Scales backing canvas dimensions via `Math.round(w * dpr)` + `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)` to prevent per-frame canvas reallocation on 125%/150% displays.

---

## 5. Eco Mode & Idle Sleep Performance Throttling

To ensure minimal battery drain on laptops and mobile devices, `renderer.js` implements a aggressive 3-stage performance control system:

| Mode / Condition | Frame Rate (FPS) | Behavior |
| :--- | :--- | :--- |
| **Normal Document PiP** | 60 FPS | Full animations, smooth kinetic scrolling, particle star drift. |
| **Eco Mode (Document PiP)** | 30 FPS | Caps render loop to 30 FPS, freezes non-essential particle movement. |
| **Eco Mode (Video PiP)** | 20 FPS | Caps video canvas stream to 20 FPS, downsizes canvas buffer to 480px. |
| **Tiny Window (<140x140px)** | 10 FPS | Throttles text redrawing to minimal update frequency. |
| **Paused / Static Lyrics** | **0 FPS (Idle Sleep)** | Redraw loop pauses completely. Wakes up only on audio `timeupdate`, seek, or resize events. |

### Implementing Idle Sleep Guard
```javascript
if (isPaused && !isSeeking && isScrollSettled) {
    // Suspend requestAnimationFrame loop
    renderingActive = false;
    return;
}
```
