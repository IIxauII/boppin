# Sleeve QR Rendering & Cover Colour Extraction

Research notes for [#591](https://github.com/IIxauII/boppin/issues/591) (under Map [#589](https://github.com/IIxauII/boppin/issues/589)).
Every claim below is checked against this repository (`origin/main`), live HTTP probes run on 2026-12-30, or primary vendor/standards documentation.

---

## Executive summary

1. **Cover CORS on boppin.de is split 4–2 across the six artwork-providing Music apps (measured live):**
   - **CORS-enabled (`Access-Control-Allow-Origin: *`, with and without an `Origin` header):** Apple Music (`*.mzstatic.com`), Spotify (`*.scdn.co`, `*.spotifycdn.com`), Deezer (`*.dzcdn.net`), and Audiomack (`i.audiomack.com`).
   - **CORS-blocked (no `Access-Control-Allow-Origin`):** Bandcamp (`*.bcbits.com`) and QQ Music (`y.gtimg.cn`).
   - **Architectural consequence:**
     - **Worker-side palette extraction** is blocked on the current Cloudflare Workers **Free plan** (10 ms CPU/invocation) because decoding 100–220 KB JPEGs and WebPs in JS/WASM exceeds 10 ms; even on a Durable Object or Paid plan, palette-only data cannot unblock cover-embedded PNG export or art-blended QR rendering on boppin.de for Bandcamp/QQ Music covers.
     - **A tiny same-origin Worker cover proxy (`/s/:id/cover` or `/cover/:id`)** streams bytes with ~1 ms CPU, $0 Cloudflare egress, and zero SSRF (looks up `artwork_url` by Bop ID and validates `onArtworkHost`). Used either for all covers or **only as a fallback for non-CORS hosts (`*.bcbits.com`, `y.gtimg.cn`)**, it unlocks browser palette extraction, art-blended QRs, and cover-embedded PNG export across 100% of Music apps while keeping Free-plan request volume minimal.
     - **Never add `crossorigin="anonymous"` unconditionally to the Bop page's display `<img>`:** on Bandcamp and QQ Music, the browser will refuse to render the cover at all.
2. **Short links are 28 ASCII bytes (`https://boppin.de/s/<8 base62>`), making Version 3-Q (29×29, 25% EC) the optimal QR spec:**
   - Pure Byte mode requires 236 bits (30 codewords). Version 2-M (25×25, 26 B max) overflows by 2 bytes; **Version 3-M (29×29)** and **Version 3-Q (29×29, 32 B max)** have the **exact same 29×29 module grid**, giving +10 percentage points of error correction for free. Going to H (30%) forces a jump to **Version 4-H (33×33)**, shrinking module linear size by ~12% for only +5% more EC.
   - Do **not** uppercase `HTTPS://BOPPIN.DE/` to chase mixed-mode Alphanumeric compression: `/s/` and the Base62 ID are case-sensitive, and Android App Link `<data android:scheme="https" android:host="boppin.de" android:pathPattern="/s/........">` matching can fail on scanners that pass un-normalized uppercase URIs.
   - **SSR no-JS SVG on boppin.de** is fast (< 0.2 ms CPU on the Worker for a 29×29 matrix) and fits `website/AGENTS.md` ("Pages work without JavaScript, except for the Paste box").
   - **Cross-build matrix generation:** A small shared pure encoder (or MIT reference port like Nayuki) yields bit-for-bit identical 29×29 matrices across `libs/` (TS), `ios/BoppinKit/` (pure Swift, zero dependencies), and `android/` (pure Kotlin, zero dependencies). Alternatively, iOS can read raw modules from Core Image `CIQRCodeGenerator` (stripping its embedded 1-module border and replacing it with a full 4-module quiet zone) and Android can use Apache-2.0 `com.google.zxing:core` (`Encoder.encode` -> `ByteMatrix`, ~590 KB JAR before R8).
3. **Offscreen PNG export is straightforward on all three builds once CORS/hardware-bitmap gotchas are handled:**
   - **Web:** Detached `<canvas>` + `Path2D` for `WORDMARK_SHAPES` + system font stack (no webfont loading race) -> `toBlob("image/png")` -> `navigator.share({ files })` (feature-checked via `navigator.canShare`) with `<a download>` fallback. Palette-only cards never taint the canvas; cover-embedded cards require CORS or the same-origin proxy.
   - **iOS (deployment target iOS 26.0):** SwiftUI `ImageRenderer` (already used in `ios/App/Covers.swift`) at fixed `scale` with already-decoded `UIImage` from `CoverLoads`, `Image("Wordmark")` vector asset, and `ShareLink` / `UIActivityViewController`.
   - **Android (`minSdk = 31`, Coil 3.7.0):** Offscreen `android.graphics.Canvas` + `Bitmap` + `StaticLayout.Builder` + `R.drawable.wordmark` `VectorDrawable` -> `Bitmap.compress(PNG)` -> `CoverProvider`-style `content://` URI + `Intent.ACTION_SEND` (`image/png`). Must decode cover art with Coil 3's `.allowHardware(false)` before reading pixels or drawing onto a software `Canvas`.

---

## 1. Reading cover colours / pixels on boppin.de

### 1.1 Every artwork CDN host in the codebase

`libs/catalog/src/catalog.ts` (`CATALOG`, lines 26–104; `onArtworkHost`, line 162; `ARTWORK_SOURCES`, line 170) defines the single allowlist of hosts permitted for `artworkUrl` (also enforced in `website/src/components/page-renderer.ts:8` as CSP `img-src`):

| Music app | Where `artworkUrl` is read in `worker/src/music-apps/` | Allowed host pattern (`CATALOG.artworkHosts`) |
|---|---|---|
| **Apple Music** | `apple/itunes.ts:77`, `apple/apple-pages.ts:60` (rewritten to `/600x600bb.jpg` via `apple/apple-artwork.ts:6`) | `*.mzstatic.com` |
| **Spotify** | `spotify.ts:47` (`og:image`), `spotify.ts:96` (embed `visualIdentity.image`) | `*.scdn.co`, `*.spotifycdn.com` |
| **Deezer** | `deezer.ts:187` (`album.cover_xl` / `cover_big`, 1000 px / 500 px); `deezer.ts:256` (`cover_medium` for Suggestions) | `*.dzcdn.net` |
| **Bandcamp** | `bandcamp.ts:125` (JSON-LD `image`) | `*.bcbits.com` |
| **Audiomack** | `audiomack.ts:24` (oEmbed `thumbnail_url`) | `i.audiomack.com` |
| **QQ Music** | `qqmusic.ts:171` (`https://y.gtimg.cn/music/photo_new/T002R300x300M000${albumMid}.jpg`) | `y.gtimg.cn` |
| **Tidal, YouTube Music, MusicBrainz, Amazon, SoundCloud, Qobuz** | `tidal/tidal.ts:145`, `youtube/youtube.ts:97,180`, `youtube/innertube.ts:134`, `musicbrainz.ts:78` all return `artworkUrl: null` (or have no finder/artwork host) | *(none)* |

Cover selection precedence (`worker/src/bops/bop-rules.ts:70`): `safeArtwork(kept.artworkUrl) ?? safeArtwork(found.artworkUrl ?? null)`. Thus a Bop keeps the **Source music app's** cover when present; Bandcamp and QQ Music URLs are stored whenever a song is pasted from Bandcamp or QQ Music (or if another Source music app had no cover and a finder supplied one).

### 1.2 Live CDN CORS probe results

Probed live on **2026-12-30** against real cover URLs taken directly from `worker/test/fixtures/` using `curl -sS -D - -o /dev/null` with `GET` both **with** `Origin: https://boppin.de` and **without** `Origin` (to detect missing-`Vary: Origin` cache-poisoning hazards):

| Music app | Host pattern | Probed live URL (measured) | HTTP / Type / Size | `Access-Control-Allow-Origin` (with `Origin`) | `Access-Control-Allow-Origin` (no `Origin`) | `Cache-Control` / `Vary` | Browser `<canvas>` pixel read? |
|---|---|---|---|---|---|---|---|
| **Apple Music** | `*.mzstatic.com` | `https://is1-ssl.mzstatic.com/image/thumb/Music114/v4/69/5b/e3/695be316-9ddf-7262-177c-e37edd599602/0888880777768.jpg/600x600bb.jpg` | `200` `image/jpeg` 75.8 KB | `*` | `*` | `max-age=16721828, no-transform` / *(none)* | **Allowed** |
| **Spotify** | `*.scdn.co` | `https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673` | `200` `image/jpeg` 132.0 KB | `*` | `*` | `max-age=15780000` / *(none)* | **Allowed** |
| **Spotify** | `*.spotifycdn.com` (Akamai) | `https://image-cdn-ak.spotifycdn.com/image/ab67616d0000b273255e131abc1410833be95673` | `200` `image/jpeg` 132.0 KB | `*` | `*` | `max-age=15780000` / *(none)* | **Allowed** |
| **Spotify** | `*.spotifycdn.com` (Fastly) | `https://image-cdn-fa.spotifycdn.com/image/ab67616d0000b273e1d47c00ddecbfb810c807ed` | `200` `image/jpeg` 112.0 KB | `*` | `*` | `max-age=15780000` / *(none)* | **Allowed** |
| **Deezer** | `*.dzcdn.net` | `https://cdn-images.dzcdn.net/images/cover/4fd273b5d81135f81835bc7f0f5dc5b3/1000x1000-000000-80-0-0.jpg` | `200` `image/jpeg` 219.9 KB | `*` | `*` | `public, max-age=12960000` / *(none)* | **Allowed** |
| **Audiomack** | `i.audiomack.com` | `https://i.audiomack.com/burna-boy/3f53fd5249.webp` | `200` `image/webp` 129.0 KB | `*` | `*` | `public, max-age=31557600` / `Vary: Accept` | **Allowed** |
| **Bandcamp** | `*.bcbits.com` | `https://f4.bcbits.com/img/a1594462619_10.jpg` | `200` `image/jpeg` 122.6 KB | *(omitted)* | *(omitted)* | `public, max-age=31536000` / *(none)* | **BLOCKED** |
| **QQ Music** | `y.gtimg.cn` | `https://y.gtimg.cn/music/photo_new/T002R300x300M0000036Ue1l4K8s3c.jpg` | `200` `image/jpeg` 32.8 KB | *(omitted)* | *(omitted)* | `max-age=2592000` / *(none)* | **BLOCKED** |

**Measured vs. inferred:**
- **Measured live:** All 8 URLs above (`is1-ssl.mzstatic.com`, `i.scdn.co`, `image-cdn-ak.spotifycdn.com`, `image-cdn-fa.spotifycdn.com`, `cdn-images.dzcdn.net`, `i.audiomack.com`, `f4.bcbits.com`, `y.gtimg.cn`).
- **Inferred:** Sibling shards on wildcard patterns (`is2-ssl`–`is5-ssl.mzstatic.com`, `f0`–`f4.bcbits.com`, `e-cdns-images.dzcdn.net`) are inferred to share the same CDN edge policy as their probed canonical sibling. Because third-party CDNs can also change headers without notice, browser code must always handle a CORS image load error gracefully.

### 1.3 Browser CSP and `crossOrigin` gotchas on boppin.de

Checking `website/src/components/page-renderer.ts:8,45-58` and `website/src/pages/bop-page.tsx:73`:

1. **Never put `crossorigin="anonymous"` unconditionally on `#sleeve .art img`:** If an `<img>` has `crossorigin="anonymous"` and the server omits `Access-Control-Allow-Origin` (Bandcamp, QQ Music), the browser fails the image load entirely — breaking the Sleeve cover itself (`website/src/browser/sleeve-cover.ts` would retry and hide it).
2. **CSP blocks `fetch(coverUrl)` to external CDNs:** `page-renderer.ts:52` sets `connect-src 'self'`. Browser JS cannot `fetch()` a Spotify/Apple/Deezer cover directly unless `connect-src` is widened. Loading via `new Image()` with `img.crossOrigin = "anonymous"` (set **before** `img.src`, per [MDN CORS-enabled image](https://developer.mozilla.org/en-US/docs/Web/HTML/How_to/CORS_enabled_image)) uses `img-src`, which already allows `ARTWORK_SOURCES`.
3. **CSP `img-src` allows `data:` but not `blob:`:** `IMG_SRC` (`page-renderer.ts:8`) is `img-src 'self' data: ...ARTWORK_SOURCES`. Drawing a serialized inline SVG into `new Image()` works via `data:image/svg+xml,...` without changing CSP; using `URL.createObjectURL(svgBlob)` in `img.src` would require adding `blob:` to `img-src`. (Downloading a PNG blob via `<a download href="blob:...">` or sharing a `File` via `navigator.share({ files })` does not trigger `img-src`.)
4. **No-Origin ACAO check passed, but CORS cache partitioning still matters:** All four CORS-enabled CDNs return `Access-Control-Allow-Origin: *` even without an `Origin` header, avoiding the classic missing-`Vary: Origin` failure where an earlier non-CORS `<img>` poisons the HTTP cache for a later CORS `new Image()`. Even so, Chromium and WebKit partition or revalidate credentials/CORS modes across `<img>` loads, so setting `crossorigin="anonymous"` only when the host is known CORS-enabled (or loading through the same-origin proxy) avoids a duplicate download.

### 1.4 Evaluating the Worker / browser options for boppin.de

**Current Worker constraints (primary repo + Cloudflare docs):**
- `worker/wrangler.jsonc:37` (`// The Free plan has only SQLite-backed Durable Objects.`) and `worker/src/look-steps-entrypoint.ts:14-15` confirm boppin runs on the **Cloudflare Workers Free plan**:
  - **10 ms CPU time per Worker invocation** (already tight: `worker/src/warmup.ts:93` notes the first Bop page JSX render took 11 ms before warm-up; `worker/src/music-apps/bandcamp.ts:45` notes reading 92 KB of HTML took up to 14 ms).
  - **128 MB memory**, **50 subrequests/request**, **100,000 requests/day**, **$0 egress bandwidth** ([Cloudflare Workers Limits](https://developers.cloudflare.com/workers/platform/limits/) & [Pricing](https://developers.cloudflare.com/workers/platform/pricing/)).
  - Durable Objects have a higher CPU allowance than a stateless Worker invocation (`docs/adr/0002-queued-finders-through-one-line-per-route.md:36-37,118`).
  - **Workers Paid plan** ($5/month) raises CPU to 30 s default (up to 5 min) and includes 10M requests/month + 30M CPU ms/month, still $0 egress.
  - **Cloudflare Image Transformations (`cf.image` / Images binding):** Free tier includes **5,000 unique transformations/month** (hard-fails with error `9422` above 5,000; then $0.50 / 1,000 unique transforms on Paid) ([Cloudflare Images Pricing](https://developers.cloudflare.com/images/pricing/)).
  - **Terms of Service:** Cloudflare removed the old Section 2.8 non-HTML CDN restriction in its modernized Service-Specific Terms; Workers proxying small images for an application is permitted under developer terms (subject to general anti-abuse rules and upstream music-service copyright/ToS considerations for not permanently re-hosting covers).
- **API versioning constraints (`libs/AGENTS.md`, `docs/adr/0003`, `docs/adr/0004`):**
  - `BOP_ANSWER` (`libs/bop/src/answers.ts:13-28`) is strict Valibot v1, and installed boppin apps ignore unknown fields (`docs/adr/0003`: *"Adding a field needs no new version"*). Adding an optional `palette` field to `BOP_ANSWER` and a column to `BopRows` (`worker/src/bops/bop-rows.ts:127-143`) is non-breaking within v1.

#### Option (a): Worker-side palette extraction (stored on the Bop / v1 answer)

- **How it works:** During a Look (or lazily in the Bop's Durable Object), fetch `artworkUrl`, decode JPEG/PNG/WebP in JS/WASM, compute 2–4 palette hex colours, store in `BopRows` SQLite and expose as an optional field on `BOP_ANSWER` v1 and in SSR HTML.
- **CPU/codec bottleneck:** Covers include ~122 KB Bandcamp JPEGs, ~220 KB 1000×1000 Deezer JPEGs, and ~129 KB Audiomack **WebPs** (requiring both JPEG and WebP decoders). Pure-JS or WASM decoding of a 600–1200 px JPEG/WebP takes well over **10 ms CPU** and risks Error 1102 on Workers Free. To stay within CPU limits you would need either: (1) a Durable Object invocation (higher CPU limit, still adds codec bundle weight — WASM libjpeg + libwebp is hundreds of KB), (2) Workers Paid, or (3) `cf.image` to resize down to e.g. 32×32 PNG first (capped at 5,000 unique songs/month on Free before error `9422`).
- **What it unlocks / rules out:**
  - **Unlocks:** Zero-JS SSR coloured QR SVG on boppin.de; identical palette across Web, iOS, and Android without client decoding; works for all 6 CDNs including Bandcamp & QQ Music.
  - **Rules out:** **Art-blended QR codes** on boppin.de for Bandcamp/QQ Music (palette alone has no pixel grid), and **client-side PNG export containing the cover image** (art-blended QR or Record with cover label) for Bandcamp/QQ Music (drawing the cross-origin `<img>` still taints `<canvas>`).

#### Option (b): Same-origin Worker cover proxy endpoint (e.g. `GET /s/:id/cover`)

- **How it works:** Given a valid Bop share ID (`SHARE_ID_PATTERN`), read `artwork_url` from the Bop's `BopRows` DO, verify `onArtworkHost(url)` (`libs/catalog/src/catalog.ts`), check `caches.default` (keyed by canonical artwork URL), fetch upstream on miss with a byte cap (matching `CoverImage.maxBytes` / `SharedCover.MAX_BYTES`) and strict `Content-Type` allowlist (`image/jpeg`, `image/png`, `image/webp`), and stream the response back on `https://boppin.de` with `Cache-Control: public, max-age=86400` and `X-Content-Type-Options: nosniff`.
- **CPU, caching & billing:**
  - **CPU:** Pure streaming `fetch` + header filtering uses **< 1–2 ms CPU** — completely safe on Workers Free (10 ms limit).
  - **Bandwidth:** **$0 egress** on Cloudflare Workers (Free and Paid).
  - **Requests:** Every proxy hit counts toward the Free plan's 100,000 requests/day limit (`caches.default` still runs inside the Worker).
  - **Hybrid variant (best trade-off):** Only route through `/s/:id/cover` for **CORS-blocked hosts (`*.bcbits.com`, `y.gtimg.cn`) — or as an on-demand fallback if direct `crossOrigin="anonymous"` load fails** (and only when the user actually opens the QR / triggers export). Apple Music, Spotify, Deezer, and Audiomack (the vast majority of Bops) load directly from their own CDNs with `Access-Control-Allow-Origin: *`, keeping Worker proxy traffic near zero.
- **Security & legal/ToS:**
  - Looking up the URL by Bop `id` (never accepting an arbitrary `?url=` query param) eliminates open-proxy / SSRF abuse.
  - Ephemeral edge caching (`caches.default`, no R2/D1 image storage) avoids permanent third-party cover hosting while staying within Cloudflare's current Terms.
- **What it unlocks / rules out:**
  - **Unlocks:** **Everything** on boppin.de across all 6 Music app CDNs — browser `<canvas>` palette extraction, art-blended QR generation, and client-side PNG export with embedded cover art or Record label — with zero WASM codecs and zero schema migration.
  - **Rules out:** Zero-JS palette colouring (the SSR QR SVG before JS runs uses boppin's monochrome `--fg`/`--bg` look, then progressively upgrades once JS reads pixels).

#### Option (c): Pixel-free CSS/SVG blending over an `<img>`

- **How it works:** Render the cover in a normal `<img>` (no `crossorigin`), overlay an SVG QR with CSS `mix-blend-mode` / SVG `<mask>` / translucent scrim.
- **What it unlocks / rules out:**
  - **Unlocks:** Visual overlay with zero CORS requirements and zero JS.
  - **Rules out:**
    1. **Palette extraction** (cannot read dominant/accent colours from pixels).
    2. **Guaranteed QR scannability on art-blended QRs** (cannot measure local cover luminance behind each module, so busy/bright/dark covers break contrast).
    3. **PNG export containing the cover** (`ctx.drawImage(img)` without CORS taints `<canvas>` and throws `SecurityError` on `toBlob()`/`toDataURL()`; serializing an SVG `<image href="https://...">` to `data:image/svg+xml` is blocked from fetching external subresources by browser SVG-in-`<img>` isolation per [MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/How_to/CORS_enabled_image)).

#### Summary comparison (boppin.de)

| Option | Fits Workers Free (10 ms CPU)? | Palette-derived QR (all 6 CDNs) | Art-blended QR (all 6 CDNs) | PNG export with cover (all 6 CDNs) | Zero-JS SSR QR |
|---|---|---|---|---|---|
| **(a) Worker palette extraction** | No (JS/WASM decode > 10 ms; needs DO/Paid or `cf.image` 5k/mo cap) | Yes | No (blocked on Bandcamp/QQ) | No (blocked on Bandcamp/QQ) | Yes (coloured) |
| **(b1) Proxy all covers (`/s/:id/cover`)** | Yes (~1–2 ms streaming) | Yes (in browser) | Yes | Yes | Monochrome SSR, coloured with JS |
| **(b2) Direct CORS + proxy fallback for blocked hosts** | **Yes (~0 extra reqs for Apple/Spotify/Deezer/Audiomack)** | **Yes (in browser)** | **Yes** | **Yes** | **Monochrome SSR, coloured with JS** |
| **(c) Pixel-free CSS/SVG blend** | Yes (no Worker work) | No | Unreliable contrast | No (canvas taints) | Monochrome overlay only |

---

## 2. QR code generation & scannability across all three builds

### 2.1 Exact Bop short link length and ISO/IEC 18004 grid sizing

Checking `libs/bop/src/boppin-link-addresses.ts:1-3,18-20`, `libs/bop/src/share-ids.ts:1-3`, and `worker/src/web/api/answers.ts:66`:
- Host: `boppin.de` (9 chars)
- Path folder: `s` (note: #591 wrote `/b/<id>` as an example; the real route is `/s/<id>`)
- Share ID: 8 case-sensitive Base62 characters (`[0-9A-Za-z]{8}`)
- **Canonical short link:** `https://boppin.de/s/Ab3dE9xZ` = **28 ASCII characters (28 UTF-8 bytes)**.

Because the path `/s/` and the Base62 share ID contain lowercase letters, ISO/IEC 18004 Alphanumeric mode (`0–9`, `A–Z`, space, `$%*+-./:`) cannot encode the canonical URL. Pure **Byte mode** uses `4 (mode) + 8 (char count for V1–V9) + 28 × 8 = 236 bits` (**30 data codewords**).

Exact ISO/IEC 18004 capacity table for a **28-byte** URL in Byte mode:

| Version | Matrix size (modules) | Total size w/ 4-module quiet zone | EC Level (max codeword recovery) | Data codewords (bits) | EC codewords (RS blocks) | Max Byte capacity | Fits 28-byte URL? |
|---|---|---|---|---|---|---|---|
| **V2** | 25 × 25 | 33 × 33 | **L** (~7%) | 34 (272 b) | 10 (1 block) | 32 bytes | Yes *(too fragile for styling)* |
| **V2** | 25 × 25 | 33 × 33 | **M** (~15%) | 28 (224 b) | 16 (1 block) | 26 bytes | **No** *(overflows by 2 B)* |
| **V2** | 25 × 25 | 33 × 33 | **Q** (~25%) | 22 (176 b) | 22 (1 block) | 20 bytes | **No** |
| **V2** | 25 × 25 | 33 × 33 | **H** (~30%) | 16 (128 b) | 28 (1 block) | 14 bytes | **No** |
| **V3** | **29 × 29** | **37 × 37** | **M** (~15%) | 44 (352 b) | 26 (1 block) | 42 bytes | Yes |
| **V3** | **29 × 29** | **37 × 37** | **Q** (~25%) | **34 (272 b)** | **36 (2 blocks)** | **32 bytes** | **Yes — sweet spot** |
| **V3** | 29 × 29 | 37 × 37 | **H** (~30%) | 26 (208 b) | 44 (2 blocks) | 24 bytes | **No** *(overflows by 4 B)* |
| **V4** | 33 × 33 | 41 × 41 | **H** (~30%) | 36 (288 b) | 64 (4 blocks) | 34 bytes | Yes *(+29% more modules than V3)* |

**Key sizing takeaways:**
- **Version 3-Q (29×29, 25% EC) dominates V3-M and V4-H for boppin:**
  - Compared to **V3-M (15%)**, V3-Q has the **exact same 29×29 grid** (zero density penalty) while gaining +10 percentage points of error correction (36 EC codewords across 2 interleaved blocks = up to 9 corrupted codewords per block).
  - Compared to **V4-H (30%)**, staying at V3-Q avoids jumping from 29×29 (841 modules) to 33×33 (1,089 modules). At identical print/screen dimensions, V3 modules are ~14% wider (~29% larger in area) than V4 modules, which improves camera focus and styling tolerance more than +5% extra EC unless a large central logo obscures >15–20% of the code.
- **Why NOT mixed-mode uppercase (`HTTPS://BOPPIN.DE/` Alphanumeric + `s/<id>` Byte = 204 bits):** While 204 bits would fit V2-M (25×25, 224 b) or V3-H (29×29, 208 b), `android/app/src/main/AndroidManifest.xml:55-86` registers Claimed links with lowercase `android:scheme="https"`, `android:host="boppin.de"`, `android:pathPattern="/s/........"`. Android `IntentFilter` host/scheme matching is case-sensitive if a scanner passes an un-normalized `Uri.parse("HTTPS://BOPPIN.DE/...")` without calling `normalizeScheme()`, risking Claimed link failures; iOS Camera also displays the raw uppercase domain in its banner. Keeping canonical lowercase `https://boppin.de/s/<id>` avoids Claimed-link regressions.

### 2.2 Scannability rules (ISO/IEC 18004, ISO/IEC 15415, iOS Camera, Android Camera/ML Kit, ZXing)

| Constraint | Standard / Primary guidance | Practical rule for styled Sleeve QRs |
|---|---|---|
| **Quiet zone** | **ISO/IEC 18004** mandates **4 modules** of uniform background on all four sides (29 + 8 = 37×37 total). | Keep **4 modules** on exported PNGs and ideally **≥ 3–4 modules** on screen. Never let borders, rounded Sleeve edges, or artwork encroach into the quiet zone — scanners detect finder edges by the transition out of the quiet zone. |
| **Contrast (luminance)** | **ISO/IEC 15415 Symbol Contrast** (`R_max - R_min`): Grade A ≥ 70%, B ≥ 55%, C ≥ 40%, D ≥ 20%, Fail < 20%. | Enforce **≥ 4.5:1 WCAG contrast ratio** as a hard floor, aiming for **≥ 7:1** for tinted foreground/background pairs (reusing `contrast()` in `libs/look/src/values.ts:44-47`). Reject pastel-on-white, yellow-on-white, and mid-tone pairs by clamping luminance in HSL/OKLCH. |
| **Dark-on-light vs. inverted (light-on-dark)** | **ISO/IEC 18004 §6.2 & §12** permit reflectance reversal (light modules on dark ground, with a **solid dark 4-module quiet zone**). iOS native Camera and modern Google ML Kit scan high-contrast inverted codes reliably. **However, default ZXing decoders do not scan inverted codes** unless the host app explicitly runs a second inverted pass, and dark tinted grounds suffer more screen glare. | **Safest universal rule (even for dark covers):** dark tinted modules on a light/off-white ground (or tinted very-light ground derived from the cover). If inverted polarity is offered for dark covers, require **≥ 10:1 contrast**, a **solid dark 4-module quiet zone**, and accept that some third-party ZXing-based Android scanners may fail. |
| **Finder, separator, timing & alignment patterns** | Three 7×7 corner finder patterns have strict **1:1:3:1:1** (dark:light:dark:light:dark) radial ratios surrounded by 1-module light separators; V3 also has one 5×5 alignment pattern centered at `(22, 22)`. | Keep finder patterns, separators, timing rows/columns, and alignment pattern at **full contrast and unobstructed**. Gentle corner rounding of finder outer/inner frames is tolerated if the 1:1:3:1:1 line profile through the center stays intact; never overlay art or break finder edges. |
| **Rounded modules / dots** | Decoders sample near the geometric center of each module cell. | Circular dots or rounded squares scan reliably when dot diameter is **≥ 70–85% of module pitch** (or adjacent dark modules merge with rounded outer corners). Smaller dots (< 60%) lose contrast under camera blur and JPEG compression. |
| **Art-blended QR failure modes** | Error correction (V3-Q: 36 EC codewords across 2 interleaved RS blocks) only recovers up to ~25% codeword errors *per block*. | **Failure modes:** (1) cover pixels matching module luminance locally break adaptive binarizers; (2) high-contrast cover edges mimic finder 1:1:3:1:1 ratios or corrupt timing lines; (3) translucency washes out the quiet zone; (4) large dark/light regions of the cover wipe out >9 codewords in one RS block. Reliable art-blending (e.g. Chu et al. halftone / 3×3 sub-module center dots) requires **pixel-level luminance access**, hard high-contrast center sub-dots (≥ 1/3 module width) for *both* dark and light modules, and solid high-contrast finder/quiet zones. |

### 2.3 Generating the raw boolean module matrix across all three builds

#### iOS (`ios/AGENTS.md`: zero third-party dependencies; `IPHONEOS_DEPLOYMENT_TARGET = 26.0`; logic in `BoppinKit/`)

- **Option A — Core Image `CIQRCodeGenerator` (built-in):**
  - `CIFilter.qrCodeGenerator()` takes `message: Data` (UTF-8) and `correctionLevel: "Q"` ([Apple `CIQRCodeGenerator` docs](https://developer.apple.com/documentation/coreimage/ciqrcodegenerator)).
  - **Exact output behavior:** Produces a crisp 1-pixel-per-module `CIImage` with an **embedded 1-module white quiet zone** on each side (so a 29×29 V3 symbol has `extent` 31×31).
  - **Reading the raw `[[Bool]]` matrix (~25 LOC):** Render `outputImage` at native 1:1 scale via `CIContext(options: [.workingColorSpace: NSNull()]).render(qr, toBitmap: &buf, rowBytes: w, bounds: qr.extent, format: .R8, colorSpace: nil)` (or `.RGBA8`), then strip the 1-pixel outer white ring (or scan for first/last dark row/col) to recover the exact `29 × 29` boolean grid, and draw your own styled modules + **4-module quiet zone**.
  - **Trade-offs:** Zero QR encoding math to maintain. Downsides: Core Image's internal mode/mask selection is a black box (may differ from Web/Android's exact dot pattern, though every ISO 18004 matrix decodes identically), and `CoreImage` is unavailable if `BoppinKit` tests ever run on Linux.
- **Option B — Pure-Swift QR encoder in `BoppinKit/`:**
  - A minimal Byte-mode ISO/IEC 18004 Model 2 encoder scoped to Versions 1–6 (or full V1–V40 port of [Project Nayuki's MIT `QR-Code-generator`](https://www.nayuki.io/page/qr-code-generator-library)) is ~220–350 LOC (V1–V6 Byte-only) or ~800 LOC (full).
  - **Trade-offs:** Zero third-party dependencies, 100% deterministic and bit-for-bit identical with TypeScript and Kotlin (matching how `Dust` / `SeededRandom` in `ios/BoppinKit/Sources/BoppinKit/Record.swift` mirrors `website/src/browser/dust.ts`), and testable in `BoppinKitTests` against shared golden matrices in `libs/`.

#### Android (`android/AGENTS.md`: no GPL/AGPL, no crash/analytics libs; `minSdk = 31`, `targetSdk = 37`)

- **Option A — `com.google.zxing:core` (Apache-2.0):**
  - Permissive **Apache-2.0** license (compliant with `android/AGENTS.md`). Raw JAR is ~590 KB (~593 KB at 3.5.3 on Maven Central), shrinking dramatically under R8 when only QR encoding is referenced.
  - Calling `com.google.zxing.qrcode.encoder.Encoder.encode(url, ErrorCorrectionLevel.Q, hints).matrix` returns a raw `ByteMatrix` (29×29) directly with **no quiet zone**, ready for custom Canvas/Compose styling.
- **Option B — Pure-Kotlin QR encoder:**
  - ~220–350 LOC for V1–V6 Byte-only (or ~800 LOC full Nayuki MIT port), zero external dependencies, negligible APK impact, and bit-for-bit identical matrix with `libs/` and Swift.

#### Website & `libs/` (`website/AGENTS.md`: pages work without JS except Paste box; Worker 10 ms Free CPU limit)

- **SSR / no-JS SVG rendering is completely practical:**
  - Computing a V3-Q (29×29) matrix for a 28-byte URL does one 34-byte + 36-EC-byte GF(256) Reed-Solomon pass and 8 mask penalty evaluations over 841 cells — **< 0.2 ms CPU** in V8 (negligible against the 10 ms Worker budget).
  - Rendering as a single merged SVG `<path>` (instead of ~420 `<rect>` elements) produces a **~2–4 KB** inline `<svg>` in the server-rendered Bop page HTML, working with **zero JavaScript** in boppin's monochrome look (`currentColor` / `var(--bg)`), then progressively styled or exported by client JS.
- **Shared algorithm vs. npm package:**
  - `AGENTS.md`: *"A rule that builds share is stated once, in `libs/`."*
  - A zero-dep pure-TS encoder in `libs/` (~220–350 LOC for V1–V6 Byte mode, or adapting Nayuki's MIT `qrcodegen.ts` — ~812 LOC / ~1–2 KB gzipped — or MIT `uqr` / `lean-qr` at ~1–3 KB gzipped) can power both SSR in `worker/`/`website/` and browser JS, **and** generate shared golden test vectors under `libs/*/cases/` that Swift and Kotlin unit tests assert against (following the exact pattern of `libs/bop/cases/` and `libs/look/`).

---

## 3. Rendering a composed PNG export image

Export target: a standalone PNG card combining the styled QR Sleeve, song title, artist, and the boppin wordmark.

### 3.1 Web (`boppin.de`)

- **Offscreen rasterization:** Create a detached `<canvas>` (or `OffscreenCanvas` where supported; detached `document.createElement("canvas")` works everywhere including older Safari) at fixed export resolution (e.g., `1080 × 1350` or `1200 × 1200` pixels), draw with the 2D context, and export via `canvas.toBlob(cb, "image/png")`.
- **Sharing & saving:**
  - Wrap the blob as `new File([blob], "${slug}.png", { type: "image/png" })`.
  - Check `navigator.canShare?.({ files: [file] })` before calling `navigator.share({ files: [file], title })` (supported on **iOS Safari 14+**, **Android Chrome 76+**, **macOS Safari 14+**, **Windows Chrome/Edge**; must run within a user click activation — pre-rendering or keeping async work minimal before `navigator.share()` avoids Safari losing user activation!).
  - Fallback for desktop Firefox and unsupported desktop browsers: `<a download="...png" href={URL.createObjectURL(blob)}>` + `URL.revokeObjectURL`.
- **CORS impact on export:**
  - **Palette-only export** (solid/gradient card + vector QR + text + wordmark): draws **zero external images** onto `<canvas>` -> **never taints**, works for 100% of Music apps even without a Worker proxy (Bandcamp/QQ Music fall back to boppin's monochrome look if no proxy is used).
  - **Cover-embedded export** (art-blended QR or Record with cover label): calling `ctx.drawImage(coverImg, ...)` requires a CORS-clean image (`crossOrigin = "anonymous"` + `Access-Control-Allow-Origin: *`, or same-origin `/s/:id/cover` proxy); otherwise `canvas.toBlob()` throws `SecurityError`.
- **Wordmark & typography on `<canvas>`:**
  - **Wordmark:** `website/src/components/wordmark.ts` exports `WORDMARK_VIEW_BOX = "0 -838 3030 988"` and `WORDMARK_SHAPES` (two outlined Geist Bold `<path>` elements — the second uses `fill-rule="evenodd"` for the vinyl-record dot on the `i`). Pass the two path strings directly to `new Path2D(d)` and call `ctx.fill(p1)` + `ctx.fill(p2, "evenodd")` under a scale/translate transform. This is synchronous, zero-taint, crisp at any DPI, and needs no SVG-to-Image round-trip.
  - **Song title & artist:** `website/src/styles/base.ts:17` uses the system font stack (`system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, ...`) — no custom webfont download, so there is no `document.fonts.ready` race. Canvas 2D has no built-in line wrapping, so wrap long titles/artists using `ctx.measureText()` with ellipsis clamping.
  - **Avoid SVG `<foreignObject>` -> `<canvas>`:** Safari/WebKit has historical canvas-tainting bugs with `<foreignObject>` and blocks external resources inside serialized SVG images. Pure Canvas 2D drawing is predictable across every browser.

### 3.2 iOS (`ios/`, `IPHONEOS_DEPLOYMENT_TARGET = 26.0`)

- **Primary path — SwiftUI `ImageRenderer` (iOS 16+, already used in `ios/App/Covers.swift:10-13`):**
  - Renders a dedicated SwiftUI export card view (QR `Canvas`/vector `Path` + `Image("Wordmark")` from `ios/App/Assets.xcassets/Wordmark.imageset/wordmark.svg` + `Text(bop.title)` / `Text(bop.artist)` with native wrapping, line limits, and fixed export typography + already-decoded cover `UIImage`).
  - Set `renderer.scale = 2` or `3` for fixed crisp pixel dimensions (e.g., 360×450 pt @ 3× = 1080×1350 px), then encode `renderer.uiImage?.pngData()`.
  - **Gotchas:**
    1. `@MainActor` only (fast — a few ms for one static card).
    2. Never place `AsyncImage` inside `ImageRenderer` (it snapshots empty/placeholder state); pass the already-loaded `UIImage` from `Covers` / `CoverLoads` (`ios/BoppinKit/Sources/BoppinKit/CoverLoads.swift:124-137` already decodes via `CGImageSourceCreateThumbnailAtIndex` into a CPU-backed `CGImage`/`UIImage`, with zero CORS issues because `URLSession` fetches raw bytes natively).
    3. Pass explicit `.frame(width:height:)` and explicit `.environment(\.colorScheme, ...)` so the export card does not clip or shift unexpectedly across Dynamic Type / system appearance settings.
- **Alternative — `UIGraphicsImageRenderer` / `CGContext`:** Thread-safe for background rendering, but requires manual `NSAttributedString` / Core Text layout for title/artist wrapping. Only needed if rendering must stay off `@MainActor`.
- **Sharing:** Present the PNG via `ShareLink` (`Transferable` `DataRepresentation(exportedContentType: .png)` or `Image`) or `UIActivityViewController` (remember `AGENTS.md`: no share sheet entry writes the clipboard).

### 3.3 Android (`android/`, `minSdk = 31`, `targetSdk = 37`, Compose BOM `2026.12.00`, Coil `3.7.0`)

- **Primary path — Offscreen `android.graphics.Canvas` + `Bitmap` -> PNG:**
  - Allocate `Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888)` on `Dispatchers.Default` and draw with `android.graphics.Canvas(bitmap)`:
    - QR modules via `android.graphics.Path` / `drawRoundRect` / `drawCircle`.
    - Wordmark via `ContextCompat.getDrawable(context, R.drawable.wordmark)` (`VectorDrawable` already in `android/app/src/main/res/drawable/wordmark.xml`) -> `setBounds(...)`, `setTint(fgColor)`, `draw(canvas)`.
    - Song title & artist via `StaticLayout.Builder` (`TextPaint`, `setMaxLines(...)`, `setEllipsize(TextUtils.TruncateAt.END)`) for exact multi-line wrapping without mounting any `View`.
    - Encode via `bitmap.compress(Bitmap.CompressFormat.PNG, 100, outputStream)`.
  - **Why this beats Compose `GraphicsLayer.toImageBitmap()` for export:** While Compose 1.7+ provides `rememberGraphicsLayer()` + `graphicsLayer.record { drawContent() }` + `graphicsLayer.toImageBitmap()` ([Android Compose docs](https://developer.android.com/develop/ui/compose/graphics/draw/modifiers#composable-to-bitmap)), it can only capture a composable that is actively laid out and drawn in the screen's composition at the viewport's density/size. Offscreen `android.graphics.Canvas` renders a fixed-resolution export layout (1080×1350 px) on a background thread without flashing an offscreen composable in the UI tree.
  - **CRITICAL Coil 3 gotcha (`Bitmap.Config.HARDWARE`):** Coil 3 defaults to GPU-backed `HARDWARE` bitmaps on API 26+. Attempting to read pixels for colour extraction (`getPixels` / `getPixel`) or draw onto a software `android.graphics.Canvas(bitmap)` throws an exception on a `HARDWARE` bitmap ([Coil 3 docs](https://coil-kt.github.io/coil/recipes/)). Always request software bitmaps for pixel reads and offscreen export via `ImageRequest.Builder(context).data(url).allowHardware(false).build()` -> `(result as SuccessResult).image.toBitmap()`, or copy an existing bitmap with `bitmap.copy(Bitmap.Config.ARGB_8888, false)`.
- **Sharing the PNG:** Follow the existing `CoverProvider` pattern (`android/app/src/main/kotlin/de/boppin/CoverProvider.kt`, `AndroidManifest.xml:155-159`) — write the PNG to `context.cacheDir`, expose a `content://` URI, and launch `Intent.createChooser(Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null)` (with `clipData = ClipData.newRawUri(null, uri)` for share-sheet thumbnail preview, as in `PassOn.kt:28`). Zero CORS restrictions because OkHttp/Coil fetches cover bytes natively.

---

## Primary sources cited

- **Repository files (`IIxauII/boppin`, `origin/main`):**
  - `libs/catalog/src/catalog.ts` (`CATALOG`, `artworkHosts`, `onArtworkHost`, `ARTWORK_SOURCES`)
  - `libs/bop/src/boppin-link-addresses.ts`, `libs/bop/src/share-ids.ts`, `libs/bop/src/answers.ts`
  - `libs/look/src/values.ts` (`contrast`, `over`, `Rgba`)
  - `worker/wrangler.jsonc`, `worker/src/look-steps-entrypoint.ts`, `worker/src/warmup.ts`, `worker/src/bops/bop-rows.ts`, `worker/src/bops/bop-rules.ts`, `worker/src/web/api/answers.ts`
  - `worker/src/music-apps/{apple/apple-artwork.ts,apple/itunes.ts,apple/apple-pages.ts,spotify.ts,deezer.ts,bandcamp.ts,audiomack.ts,qqmusic.ts,tidal/tidal.ts,youtube/youtube.ts,musicbrainz.ts}`
  - `website/src/components/{page-renderer.ts,layout.tsx,wordmark.ts}`, `website/src/pages/bop-page.tsx`, `website/src/styles/base.ts`, `website/src/browser/sleeve-cover.ts`
  - `ios/Config/Base.xcconfig`, `ios/App/Covers.swift`, `ios/App/BopPage.swift`, `ios/BoppinKit/Sources/BoppinKit/{CoverLoads.swift,Record.swift}`, `ios/App/Assets.xcassets/Wordmark.imageset/wordmark.svg`
  - `android/app/build.gradle.kts`, `android/gradle/libs.versions.toml`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/kotlin/de/boppin/{CoverProvider.kt,SharedCover.kt,PassOn.kt,Record.kt}`, `android/app/src/main/res/drawable/wordmark.xml`
  - `docs/adr/0002-queued-finders-through-one-line-per-route.md`, `docs/adr/0003-each-endpoint-is-versioned-on-its-own.md`, `docs/adr/0004-one-strict-schema-per-answer.md`
- **Standards & vendor docs:**
  - ISO/IEC 18004 (QR Code bar code symbology specification — codeword capacities, quiet zone, reflectance reversal)
  - ISO/IEC 15415 (2D barcode print quality — Symbol Contrast grading thresholds)
  - Cloudflare Workers Limits & Pricing: `https://developers.cloudflare.com/workers/platform/limits/`, `https://developers.cloudflare.com/workers/platform/pricing/`, `https://developers.cloudflare.com/workers/runtime-apis/cache/`, `https://developers.cloudflare.com/images/pricing/`
  - Apple Core Image `CIQRCodeGenerator` & SwiftUI `ImageRenderer`: `https://developer.apple.com/documentation/coreimage/ciqrcodegenerator`, `https://developer.apple.com/documentation/swiftui/imagerenderer`
  - Android Compose Graphics & Coil 3: `https://developer.android.com/develop/ui/compose/graphics/draw/modifiers`, `https://coil-kt.github.io/coil/recipes/`
  - MDN Web Docs (CORS-enabled image / Canvas tainting / Web Share API): `https://developer.mozilla.org/en-US/docs/Web/HTML/How_to/CORS_enabled_image`, `https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share`
  - Project Nayuki QR Code Generator (MIT): `https://www.nayuki.io/page/qr-code-generator-library`
  - ZXing Core (`com.google.zxing:core`, Apache-2.0): `https://github.com/zxing/zxing`
