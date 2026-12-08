# System Architecture, Search Engine & Data Protocols

This document details the background architecture, Chrome extension messaging protocols, multi-source lyric searching, Levenshtein title scoring, LRC parsing algorithms, and storage management for **Flying Lyrics**.

---

## 1. Background Service Worker (`src/background/background.js`)

Manifest V3 requires background logic to run in an ephemeral service worker (Chromium) or Event Page (Firefox). `background.js` imports 10 modular components using `importScripts()` (or manifest `background.scripts` in Firefox) and persists `flDevTemporary` in `chrome.storage.session` (with `local` fallback) across suspensions:
1. [`storage.js`](../../../../src/background/storage.js): Abstraction around `chrome.storage.sync` and `chrome.storage.local` with `readRawArea` / `readDefaultsArea` error fallbacks.
2. [`analytics.js`](../../../../src/background/analytics.js): Privacy-respecting Google Analytics 4 telemetry module.
3. [`romanizer.js`](../../../../src/background/romanizer.js): Multi-language transliteration (JA/KO/ZH).
4. [`search/sanitizer.js`](../../../../src/background/search/sanitizer.js): Metadata cleaning and dual-title alias extraction.
5. [`search/scoring.js`](../../../../src/background/search/scoring.js): Levenshtein distance, multi-artist scoring, and candidate ranking.
6. [`search/network.js`](../../../../src/background/search/network.js): Resilient network requests with timeouts.
7. [`search/providers/lrclib.js`](../../../../src/background/search/providers/lrclib.js): LRCLIB API adapter.
8. [`search/providers/netease.js`](../../../../src/background/search/providers/netease.js): NetEase Cloud Music search & LRC fetcher.
9. [`search/providers/kugou.js`](../../../../src/background/search/providers/kugou.js): Two-tier KuGou search & Base64 decoder.
10. [`searchEngine.js`](../../../../src/background/searchEngine.js): Coordinator orchestrating multi-provider queries.

### Extension Lifecycle
- **Install Event**: Sets initial storage defaults (`telemetryConsent: true`, `needsOnboardingTour: true`), records installation timestamp, and opens [`welcome.html`](../../../../src/pages/welcome.html).
- **Update Event**: Resets review triggers and opens `welcome.html?reason=update`.

---

## 2. Runtime Messaging Protocol

Communication between Content Scripts, Extension Popup, and Background Worker uses `chrome.runtime.sendMessage` and `chrome.runtime.onMessage` (`messageUtils.js` provides `fl.sendFireAndForget()` and a `250ms` wake-up retry for transient Firefox Event Page suspension errors):

| Message `type` | Direction | Payload | Response | Description |
| :--- | :--- | :--- | :--- | :--- |
| `UNIFIED_AUTO_SEARCH` | Content Script → Background | `{ rawArtist, rawTitle, duration, timeoutMs }` | `{ result: { syncedLyrics, plainLyrics, trackName, artistName, id, source, offset } }` | Triggered when active playing track changes. Concurrently queries providers and returns the highest ranked match. |
| `UNIFIED_SEARCH` | Popup → Background | `{ query, duration, cleanArtist, cleanTitle, timeoutMs }` | `{ results: [...candidates], hasTimeout: boolean }` | Triggered by manual search dialog in Popup UI. Returns ranked candidates array. |
| `FETCH_NETEASE` | Content Script / Popup → Background | `{ id, timeoutMs }` | `{ lyric, id }` | Lazily fetches raw LRC content for a specific Netease track ID. |
| `FETCH_LRCLIB` | Content Script / Popup → Background | `{ id, timeoutMs }` | `{ syncedLyrics, plainLyrics, ... }` | Fetches exact LRCLIB record by ID. |
| `FETCH_KUGOU` | Content Script / Popup → Background | `{ id, accesskey, timeoutMs }` | `{ lyric, id }` | Lazily fetches raw Base64-decoded LRC content for a specific KuGou song ID and access key. |
| `TRACK_EVENT` | Any → Background | `{ eventName, params }` | `{ success: boolean }` | Dispatches telemetry event to Google Analytics. |
| `FOCUS_TAB` | Content Script → Background | `{}` | `{ status: 'ok' }` | Focuses the current web player tab and browser window. |

---

## 3. Lyric Search Engine & Scoring Algorithm (`src/background/searchEngine.js`)

The search engine executes a concurrent, multi-stage search strategy across **LRCLIB**, **NetEase**, and **KuGou**:

```
[ Track Event: Title / Artist / Duration ]
                   │
                   ▼
  Metadata Cleaning & Romaji Transliteration
   (cleanTitle, cleanArtist, getQueryMetadata)
                   │
         ┌─────────┼─────────┐
         ▼         ▼         ▼
    LRCLIB      NetEase    KuGou
    Search      Search     Two-Tier Search
         └─────────┬─────────┘
                   ▼
       Candidate Normalization
                   │
                   ▼
    Candidate Scoring & Ranking
  (Title Similarity + Multi-Artist Similarity + Duration Delta Penalty + Synced Bonus)
                   │
                   ▼
    Sorted Candidate Array Walk
   (Lazy evaluation of NetEase & KuGou raw LRCs)
                   │
                   ▼
         Return Best Match
```

### Two-Tier KuGou Search Pipeline
1. **Tier 1 (Direct Keyword Fast Path)**: Hits `https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=<query>&hash=`. Highly accurate and fast for exact song/artist strings.
2. **Tier 2 (Fuzzy Song Search Fallback)**: Hits `https://msearch.kugou.com/api/v3/search/song?keyword=<query>&page=1&pagesize=4` to retrieve track hashes (`FileHash` / `HQFileHash`), then resolves hashes via `lyrics.kugou.com/search?hash=<hash>`. Recovers songs with stylized titles or alternate metadata tags.
3. **Decryption/Decoding**: KuGou returns Base64 UTF-8 encoded LRC content via `lyrics.kugou.com/download?id=<id>&accesskey=<accesskey>&fmt=lrc&charset=utf8`, decoded in background worker.

### Metadata Cleaning & Multi-Artist Extraction
1. **Title Cleaning (`cleanTitle`)**: Strips bracketed noise terms (e.g. `[Official Video]`, `(Remastered 2021)`, `(feat. Drake)`, `Acoustic Version`), Asian full-width bracketed notes (`【...】`, `「...」`, `『...』`), and anime/OST tags.
2. **Dual-Title & Alias Decomposition (`extractTitleAliases`)**: Decomposes multi-part and bilingual titles (e.g. `Title (Original / Romaji)`) into distinct candidate queries to search native and romanized catalog entries independently.
3. **Multi-Artist Tokenization (`splitArtists`)**: Splits collaborative artist strings on `[,;&/|、・]` and collaboration keywords (`feat.`, `ft.`, `featuring`, `with`, `vs.`).
4. **Collaborative Artist Similarity (`getArtistSimilarity`)**:
   - Performs primary artist comparison with Romaji transliteration.
   - For multi-artist tracks, runs pairwise Cartesian product comparisons between query artists and candidate artists across original and romanized representations:
     $$\max_{qa \in Q, ca \in C} \max(\text{Sim}(qa, ca), \text{Sim}(qa, ca_{\text{romaji}}), \text{Sim}(qa_{\text{romaji}}, ca), \text{Sim}(qa_{\text{romaji}}, ca_{\text{romaji}}))$$
   - Awards strong scores ($\ge 90$) when any collaborative member matches with high confidence.
5. **Transliteration Search Pass (`transliterateText`)**: For CJK/non-ASCII metadata, executes cached Google Translate romanization (`dt=rm`) queries to match romanized catalog entries in LRCLIB, NetEase, and KuGou.

### Levenshtein Title Similarity & Multi-Pass Evaluation
- `levenshtein(a, b)`: Calculates minimum single-character edit operations (insertions, deletions, substitutions) using two `Int32Array` buffers.
- `titleSimilarity(a, b)`: Normalizes edit distance to a percentage `0..100%`:
  $$\text{Similarity} = \left(1 - \frac{\text{Levenshtein}(a, b)}{\max(|a|, |b|)}\right) \times 100$$
- `getTitleSimilarity()`: Evaluates candidate variations (Original Title vs Query, Romaji Title vs Query, Short Title vs Query) and takes the maximum score to ensure cross-script matching (e.g. Japanese Kanji title vs Romaji search query).

### Candidate Scoring Function (`scoreCandidate`)
Each candidate receives a total numeric score:
$$\text{Score} = S_{\text{title}} + S_{\text{artist}} - P_{\text{duration}} + B_{\text{synced}} + B_{\text{source}}$$
- $S_{\text{title}}$: Title similarity percentage ($0..100$).
- $S_{\text{artist}}$: Artist similarity percentage ($0..100$), boosted if primary artist or collaboration member matches.
- $P_{\text{duration}}$: Penalty proportional to $| \text{Track Duration} - \text{Candidate Duration} |$. Penalties escalate steeply if duration mismatch exceeds 5 seconds. Duration matching is protected with cross-script tolerance for transliterated title matches.
- $B_{\text{synced}}$: $+30$ point bonus for synced lyrics containing `[mm:ss.xx]` timestamps.
- $B_{\text{source}}$: Prioritization weighting between LRCLIB, NetEase, and KuGou.

### Lazy LRC Evaluation
NetEase and KuGou search return metadata without full LRC bodies. To conserve bandwidth, `getBestAutoMatch()` walks down the pre-sorted candidate list and lazily executes `fetchNeteaseRaw(id)` or `fetchKugouRaw(id, accesskey)` only for top candidates until a valid synced LRC is confirmed.

---

## 4. Multi-Tier Translation Waterfall (`src/content/services/translator.js`)

When line translation is enabled, lyrics are processed through an automated fallback cascade coordinated by `services.js` and executed in `translator.js`:
1. **Tier 1 (Cache)**: Checks in-memory Map and persistent `chrome.storage.local` cache.
2. **Tier 2A (Google Translate API)**: Queries `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t` with auto-detected source language.
3. **Tier 2B (MyMemory Translated API)**: If Google Translate fails or hits rate limits, falls back to `https://api.mymemory.translated.net/get?q=...&langpair=<src>|<target>`.
4. **Tier 2C (NetEase Community Translations)**: Uses pre-synced `tlyric` / `romalrc` translation lines packaged with NetEase track metadata.

---

## 5. Storage & Configuration Manager (`src/background/storage.js`)

Centralized storage wrapper: `FLYING_LYRICS.storage`. Supports dynamic switching between `chrome.storage.sync` and `chrome.storage.local` based on user preference (`syncStorage: true/false`).

### Storage Keys & Schemas
- `trackOffsets`: Map of track signatures (`"artist - title"`) to individual sync timing offsets in milliseconds (e.g. `{ "YOASOBI - Racing Into The Night": -450 }`).
- `globalOffset`: Master baseline offset in milliseconds applied to all songs.
- `themeSettings`: Custom HSL color selections (`#06b6d4`, `#f472b6`, `#f6cfa8` Sunset Ocean defaults), blur radius, darkness level, font family, and per-mode saved window dimensions (`lastPipWidth/Height`, `lastSkinPipWidth/Height`, `lastWindowPipWidth/Height`).
- `options`: User options (`ecoMode`, `fluidScrolling`, `autoLaunch`, `galaxyMode` driving Aurora Mode, `showTranslation`), plus `popup-permissions.js` on-demand host permission checks (`CORE_ORIGINS`, `COMMUNITY_ORIGINS`).
- `.fly` Export/Import Protocol: Configuration files are encrypted/decrypted using a lightweight XOR bitwise cipher (`scrambleConfig` / `unscrambleConfig` in `utils.js`) with native file dialog pickers (local popup navigation keys `lastPopupTab`, `lastVisualSubTab`, and `lastSkinGalleryTab` are excluded from exports).
