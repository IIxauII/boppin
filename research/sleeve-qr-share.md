# Sharing a Sleeve QR Code from the Share Button

Research for [#590](https://github.com/IIxauII/boppin/issues/590) (Map [#589](https://github.com/IIxauII/boppin/issues/589)): how `boppin.de`, the iOS boppin app, and the Android boppin app can offer **"Share as QR code"** from the Bop page's Share button, comparing OS share-sheet custom actions against an in-app Share menu, and establishing how each platform hands off a composed PNG cleanly.

## Verdict at a glance

| Criterion | OS share-sheet custom action | In-app Share menu ("Share link" / "Share as QR code") |
| :--- | :--- | :--- |
| **boppin.de (Web)** | **Not possible** — Web Share API has no custom-action hook. | **Works everywhere**, including desktop browsers without `navigator.share` (via "Download QR code"). |
| **iOS (target iOS 26)** | Requires replacing `ShareLink` with `UIActivityViewController` + custom `UIActivity`; sits in the lower actions list and forces a **two-sheet hop** (link sheet → dismiss → PNG sheet). | **Works cleanly** with SwiftUI `Menu` + `Button` items presenting `UIActivityViewController` via `.sheet(item:)` (avoiding `ShareLink`-inside-`Menu` dismissal bugs). |
| **Android (`minSdk 31`, `targetSdk 37`)** | `ChooserAction` requires **API 34 (Android 14+)** — silently absent on Android 12–13 (API 31–33), and forces a **two-chooser hop** via `PendingIntent` + trampoline Activity. | **Works on every supported Android (API 31+)** using Material 3 `DropdownMenu` anchored to the Share `IconButton`, firing either the existing `text/plain` chooser or an `image/png` chooser. |
| **PNG generation cost** | Lazy (only when tapped). | Lazy (only when tapped). |
| **Cross-platform consistency** | Fragmented (absent on Web and Android 12–13; double-sheet UX on iOS and Android 14+). | **One model across all three platforms**, one tap to open menu, one tap to share link or QR PNG. |

**Recommendation:** Use an **in-app Share menu** on the Share button across all three platforms rather than OS share-sheet custom actions. Keep the existing Copy button one-tap for fast link copying, and have the Share button open a two-item menu (**Share link** / **Share as QR code**, with **Download QR code** on browsers that cannot share image files).

---

## Current implementation in this repo

- **boppin.de (`website/`)**
  - `website/src/pages/bop-page.tsx`: `PassOn` renders `<div class="pass-on" hidden>` containing the Copy button (`data-copy`) and Share button (`data-share`, `data-title`, itself `hidden`).
  - `website/src/browser/copy-and-share.ts`: unhides `.pass-on` on load, unhides `[data-share]` only when `"share" in navigator`, and calls `navigator.share({ title, url })` on click.
  - `website/AGENTS.md`: *"Pages work without JavaScript, except for the Paste box."* Today `.pass-on` is hidden without JS; the page remains usable via its music-app links and address bar.
- **iOS boppin app (`ios/`)**
  - Deployment target: **`IPHONEOS_DEPLOYMENT_TARGET = 26.0`**, Swift 6.0, `TARGETED_DEVICE_FAMILY = 1` (iPhone-only, runs in compatibility mode on iPad), zero third-party dependencies (`ios/Config/Base.xcconfig`, `ios/BoppinKit/Package.swift`, `ios/AGENTS.md`).
  - `ios/App/BopPage.swift`: `PassOnButtons` uses `ShareLink(item: passOn.link, preview: SharePreview(passOn.header, image: cover ?? record, icon: record))`.
  - `ios/BoppinKit/Sources/BoppinKit/ShareCardController.swift`: the Second share sheet already wraps `UIActivityViewController` with a `UIActivityItemSource` (`SecondShareSheetItem`) that supplies `LPLinkMetadata` (`originalURL`, `url`, `title`, `iconProvider`, `imageProvider`).
  - `ios/App/Info.plist`: **does not currently declare `NSPhotoLibraryAddUsageDescription`** (required once the app shares images and a person taps "Save Image").
- **Android boppin app (`android/`)**
  - SDK targets: **`minSdk = 31`** (Android 12), **`targetSdk = 37`**, `compileSdk = 37.2`, Compose Material 3 (`android/app/build.gradle.kts`).
  - `android/app/src/main/kotlin/de/boppin/BopPage.kt` and `PassOn.kt`: the Share `RoundButton` (`IconButton`) launches `passOn.shareIntent(sharedCover.of(bop))`, which creates `Intent(Intent.ACTION_SEND)` with `type = "text/plain"`, `EXTRA_TEXT = link`, `EXTRA_TITLE = header`, `clipData = ClipData.newRawUri(null, cover)`, and `FLAG_GRANT_READ_URI_PERMISSION`, wrapped in `Intent.createChooser(send, null)`.
  - `android/app/src/main/kotlin/de/boppin/CoverProvider.kt` and `AndroidManifest.xml`: already registers a private `ContentProvider` (`android:exported="false"`, `android:grantUriPermissions="true"`, authority `${applicationId}.covers`) serving `jpg`/`png`/`webp` from `cacheDir/shared-covers/` with `getType`, `openFile` (read-only), and `query` (`OpenableColumns.DISPLAY_NAME`, `OpenableColumns.SIZE`). `SharedCover.cleanupOld()` deletes every other file in `shared-covers/` whenever a cover is saved, and `CoverProvider.NAME` restricts filenames to `[A-Za-z0-9]*\.(jpg|png|webp)`.

---

## 1. OS share-sheet custom actions

### iOS

- **SwiftUI `ShareLink` cannot add custom actions.** `ShareLink` only accepts `Transferable` items, optional `subject`/`message`, `SharePreview`, and a label; it has no `applicationActivities` parameter ([Apple Developer: `ShareLink`](https://developer.apple.com/documentation/swiftui/sharelink)).
- **`UIActivityViewController` + custom `UIActivity` is required.** `UIActivityViewController(activityItems:applicationActivities:)` accepts custom `UIActivity` subclasses ([Apple Developer: `UIActivityViewController`](https://developer.apple.com/documentation/uikit/uiactivityviewcontroller), [`UIActivity`](https://developer.apple.com/documentation/uikit/uiactivity)).
- **Placement inside the sheet:** `UIActivity.Category` has `.action` (default) and `.share` ([Apple Developer: `UIActivity.Category`](https://developer.apple.com/documentation/uikit/uiactivity/category)). `.action` activities appear in the vertical **actions list below the horizontal apps row** (alongside Copy, Save to Files, etc.); `.share` activities are grouped as sharing services in the horizontal apps row. "Share as QR code" is an action transforming the shared item rather than a destination app, so `.action` puts it below the apps row—easy to miss if the person has not scrolled down.
- **Handing off to a second PNG share sheet:** A `UIActivity` can either:
  1. Override `activityViewController` to return a view controller that UIKit presents modally over the sheet, dismissing via `activityDidFinish(_:)` ([Apple Developer: `UIActivity.activityViewController`](https://developer.apple.com/documentation/uikit/uiactivity/activityviewcontroller)), or
  2. Perform no UI inside `perform()`, call `activityDidFinish(true)`, and have the host view controller inspect `activityType` in `UIActivityViewController.completionWithItemsHandler` to present a **second `UIActivityViewController`** carrying the generated PNG once the first sheet finishes dismissing.
  Both flows create a visibly awkward **sheet → dismiss → second sheet** transition (or nested modal sheet) just to share an image.
- **Preserving `SharePreview` / `LPLinkMetadata` when leaving `ShareLink`:** Moving off `ShareLink` does **not** lose the rich link header. Conforming a wrapper to `UIActivityItemSource` and implementing `activityViewControllerLinkMetadata(_:)` supplies `LPLinkMetadata` (`originalURL`, `url`, `title`, `iconProvider`, `imageProvider`) directly ([Apple Developer: `activityViewControllerLinkMetadata(_:)`](https://developer.apple.com/documentation/uikit/uiactivityitemsource/activityviewcontrollerlinkmetadata(_:))). `SecondShareSheetItem` in `ios/BoppinKit/Sources/BoppinKit/ShareCardController.swift` already implements this exact pattern.

### Android

- **API and minimum version:** Custom actions on the Android Sharesheet use `android.service.chooser.ChooserAction` (`ChooserAction.Builder(icon, label, action)`) passed as a `Parcelable[]` in `Intent.EXTRA_CHOOSER_CUSTOM_ACTIONS` on the chooser `Intent`. Both `ChooserAction` and `EXTRA_CHOOSER_CUSTOM_ACTIONS` were introduced in **API level 34 (Android 14)** ([Android Developers: `ChooserAction`](https://developer.android.com/reference/android/service/chooser/ChooserAction), [`Intent.EXTRA_CHOOSER_CUSTOM_ACTIONS`](https://developer.android.com/reference/android/content/Intent#EXTRA_CHOOSER_CUSTOM_ACTIONS), [Send simple data to other apps](https://developer.android.com/training/sharing/send)).
- **Limit and placement:** The Sharesheet accepts **up to 5** `ChooserAction` entries and displays them in a compact action row near the top of the sheet ([Android Developers: Send simple data to other apps](https://developer.android.com/training/sharing/send)). Android 14 also provides a single `Intent.EXTRA_CHOOSER_MODIFY_SHARE_ACTION` slot in the preview area meant for editing what is being shared before sending ([Android Developers: `Intent.EXTRA_CHOOSER_MODIFY_SHARE_ACTION`](https://developer.android.com/reference/android/content/Intent#EXTRA_CHOOSER_MODIFY_SHARE_ACTION)).
- **Triggering a PNG share via `PendingIntent`:** Each `ChooserAction` fires an immutable `PendingIntent` when tapped, and the Sharesheet dismisses. Because Android 14+ enforces **Background Activity Launch (BAL)** restrictions ([Android Developers: Restrictions on starting activities from the background](https://developer.android.com/guide/components/activities/background-starts)), firing a `BroadcastReceiver` that tries to call `startActivity(createChooser(...))` is blocked or fragile; the `PendingIntent` must target an `Activity` (`PendingIntent.getActivity(...)` with `FLAG_IMMUTABLE`), e.g. a transparent/trampoline Activity or `MainActivity` (`onNewIntent`) that renders the PNG and immediately launches a **second `Intent.createChooser`** with `image/png`—again causing a jarring two-chooser jump.
- **Below API 34 (`minSdk = 31`):** This repo's `minSdk` is **31 (Android 12)** (`android/app/build.gradle.kts`). On Android 12 and 13 (API 31–33), `ChooserAction` does not exist at runtime (`NoClassDefFoundError` unless guarded by `Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE`), and the Sharesheet ignores custom-action extras. Anyone on Android 12–13 would have **no way to share a QR code** unless an in-app entry point existed anyway.

### Web (`boppin.de`)

- **No custom share-sheet actions exist in Web Share API.** The W3C `ShareData` dictionary defines only `files`, `title`, `text`, and `url` ([W3C Web Share API](https://www.w3.org/TR/web-share/)). A webpage cannot inject actions into the OS share sheet on any browser.
- **`navigator.canShare({ files })` browser support** (requires a Secure Context `https://` or `localhost`, main window only, not Workers; [MDN: `Navigator.canShare()`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/canShare), [MDN: `Navigator.share()`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share), [web.dev: Web Share](https://web.dev/articles/web-share)):
  - **Safari iOS:** Supported since **iOS 14** (text/URL since 12.2; `canShare` / `files` from 14/15).
  - **Safari macOS:** Supported since **Safari 14** (text/URL since 12.1).
  - **Chrome Android:** Supported since **Chrome 89** (file sharing in `share()` from Chrome 75, `canShare()` from Chrome 89).
  - **Chrome / Edge desktop:** Supported on **Windows and ChromeOS** (Edge 81+, Chrome 89+) and **Chrome on macOS since Chrome 128** ([web.dev: Web Share](https://web.dev/articles/web-share)); **unsupported on Linux** desktop browsers (no standardized OS share dialog).
  - **Firefox:** **Unsupported on desktop** (disabled by default behind experimental prefs); on **Firefox for Android**, file-sharing support via `canShare({ files })` has historically lagged or remained incomplete across releases, so **feature detection (`navigator.canShare?.({ files: [file] })`) is mandatory**—never branch on user-agent strings.
- **Quirks when mixing `files` with `url` or `text`:**
  - The Web Share spec leaves mixed payloads (`files` + `url`/`text`) to OS conventions, and real share targets routinely drop one half ([W3C Web Share Issue #279](https://github.com/w3c/web-share/issues/279)).
  - On **iOS Safari / WebKit**, passing `url` or `text` (and in some apps even `title`) alongside `files` can cause targets such as WhatsApp, Instagram, or Notes to drop the image or share only the URL/text, or fail silently even when `canShare()` returned `true`.
  - On **Chrome Android**, Chromium maps `files` + `text`/`url` to `ACTION_SEND` with both `EXTRA_STREAM` and `EXTRA_TEXT`, and many Android apps read only one of the two.
  - **Rule for QR sharing on Web:** Pass **only `{ files: [file] }`** (optionally `{ files: [file], title }` after testing target apps on iOS Safari; do **not** attach `url` or `text` alongside the PNG—the QR code already carries the short link).

---

## 2. In-app Share menu alternative

Replacing the single-action Share button with a compact menu offering **"Share link"** and **"Share as QR code"** works uniformly across all three platforms.

### iOS

- **SwiftUI `Menu` on the Share button:** Replace the `ShareLink` in `PassOnButtons` (`ios/App/BopPage.swift`) with a SwiftUI `Menu` using the existing `RoundFace(symbol: "square.and.arrow.up", filled: false)` as its label ([Apple Developer: `Menu`](https://developer.apple.com/documentation/swiftui/menu)).
- **Avoid putting `ShareLink` directly inside `Menu`:** In UIKit/SwiftUI, `Menu` is backed by a transient context-menu controller (`UIContextMenuActionsOnlyViewController`). Triggering a `ShareLink` inside a `Menu` has well-known presentation races where dismissing the menu immediately tears down or prevents the system share sheet, and `ShareLink` does not expose a completion callback for cleaning up temporary PNG files.
- **Recommended SwiftUI pattern:** Put two standard `Button` items inside `Menu` that set an `@State private var shareSheet: ShareSheetItem?` (enum with `.link` or `.qrCode(URL)`), and present a single `UIViewControllerRepresentable` wrapping `UIActivityViewController` via `.sheet(item: $shareSheet)`:
  - **"Share link"** presents `UIActivityViewController` with a shared `UIActivityItemSource` (reusing `SecondShareSheetItem`'s `LPLinkMetadata` logic from `BoppinKit`, keeping `PassOn`'s link preview identical to today).
  - **"Share as QR code"** composes the Sleeve QR PNG on demand, writes it to a temporary `.png` file, and presents `UIActivityViewController` with that file URL (deleting the temp file in `completionWithItemsHandler`).
  - Configure `popoverPresentationController?.sourceView` / `sourceRect` (just as `ShareCardController.swift` already does) so iPad compatibility mode never hits an unanchored-popover exception.

### Android

- **Material 3 `DropdownMenu` in Compose:** Wrap the Share `RoundButton` (`IconButton`) and a `DropdownMenu` inside a `Box` in `PassOnButtons` (`android/app/src/main/kotlin/de/boppin/BopPage.kt`), using `androidx.compose.material3.DropdownMenu` and `DropdownMenuItem` ([Android Developers: Menus in Compose](https://developer.android.com/develop/ui/compose/components/menu)). `androidx.compose.material3` is already declared in `android/app/build.gradle.kts`.
- **Menu items:**
  1. **"Share link"**: dismisses the menu and runs the existing coroutine calling `context.startActivity(passOn.shareIntent(sharedCover.of(bop)))`.
  2. **"Share as QR code"**: dismisses the menu, composes/saves the Sleeve QR PNG on `Dispatchers.Default`/`IO`, and calls `context.startActivity(passOn.shareQrIntent(pngUri))` (using `ACTION_SEND` + `image/png`, detailed below).
- Works identically from **API 31 (Android 12)** through **API 37**, with zero BAL/trampoline complexity and zero double-chooser hop.

### Web (`boppin.de`)

- **Lightweight popover menu:** Use the native HTML **Popover API** (`popover="auto"` on the menu container + `popovertarget="share-menu"` on the Share button), which has been **Baseline across all major browsers since April 2024** (Chrome/Edge 114+, Safari 17+, Firefox 125+; [MDN: Popover API](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API)).
  - Native `popover="auto"` gives light-dismiss (click outside) and `Escape`-key closing with almost no JS.
  - Because CSS Anchor Positioning is newer than Popover, position the popover either with simple relative positioning/JS bounding-rect placement or progressive enhancement (`position-anchor` with a tiny fallback).
- **Desktop and unsupported browsers (where Share is `hidden` today):**
  - Currently `website/src/browser/copy-and-share.ts` hides `[data-share]` whenever `!("share" in navigator)`, so desktop Firefox and desktop Linux Chrome users see only the Copy button.
  - With a Share menu, **always show the Share button when JS is running** and adapt its menu items via feature detection:
    - Show **"Share link"** only when `"share" in navigator` (otherwise Copy already covers the link, or keep Copy as the primary round button next to it).
    - Show **"Share as QR code"** when `navigator.canShare?.({ files: [probePng] })` is true (using a tiny 1-byte `new File([new Uint8Array(1)], "qr.png", { type: "image/png" })` probe at startup—`canShare()` does **not** require transient activation; [W3C Web Share API](https://w3c.github.io/web-share/)).
    - Otherwise show **"Download QR code"** (a direct PNG download via `<a download>`), so desktop Firefox/Chrome/Linux users still get the Sleeve QR code cleanly. (When `"share" in navigator` is absent, clicking the Share button can either open a single-item menu or act directly as a QR button / download—an UX choice for design.)
- **No-JS behaviour (`website/AGENTS.md`):**
  - Today `<div class="pass-on" hidden>` is hidden without JS because both Copy and Web Share require JS.
  - If the Sleeve QR PNG is rendered **client-side** (Canvas / JS), keeping the menu JS-gated matches today's contract—the page still works without JS for listening on every music app.
  - If a server endpoint (e.g. `/s/<id>/qr.png`) exists later, a plain `<a href="/s/<id>/qr.png" download>` could even work without JS; otherwise no extra server endpoint is required for the share flow itself.

---

## 3. Sharing a composed PNG file cleanly on all three platforms

### iOS

- **Preferred payload: temporary `.png` file `URL` (or `UIActivityItemSource` returning that `URL` + `LPLinkMetadata`).**
  - Passing a **local `.png` file `URL`** (written to `FileManager.default.temporaryDirectory`, e.g. `boppin-<id>.png` or sanitized `<title>.png`) preserves lossless PNG bytes and the filename across **AirDrop, Files, WhatsApp, Messages, Instagram, and "Save Image"**, and lets `UIActivityViewController` show a crisp thumbnail preview without forcing JPEG re-encoding.
  - If using SwiftUI `ShareLink` instead of `UIActivityViewController`, conform a wrapper struct to `Transferable` using `FileRepresentation(exportedContentType: .png)` (returning `SentTransferredFile(url)`) or `DataRepresentation(exportedContentType: .png)` with `.suggestedFileName(...)` ([Apple Developer: `Transferable`](https://developer.apple.com/documentation/coretransferable/transferable), [`FileRepresentation`](https://developer.apple.com/documentation/coretransferable/filerepresentation), [`DataRepresentation`](https://developer.apple.com/documentation/coretransferable/datarepresentation)). Avoid passing a bare `UIImage` directly if filename or lossless PNG encoding matters, as some targets re-encode `UIImage` or lose the filename.
  - To control the share-sheet header title and thumbnail cleanly when passing a file URL to `UIActivityViewController`, wrap the `.png` `URL` in a `UIActivityItemSource` implementing `activityViewControllerLinkMetadata(_:)` with `metadata.title = passOn.header` and `metadata.imageProvider = NSItemProvider(object: uiImage)` (or `metadata.url = fileURL`).
- **Critical `Info.plist` requirement (`NSPhotoLibraryAddUsageDescription`):**
  - When a person taps **"Save Image"** inside `UIActivityViewController` (or `ShareLink`), iOS writes to Photos and **immediately crashes** if `NSPhotoLibraryAddUsageDescription` is missing from `ios/App/Info.plist` ([Apple Developer: `NSPhotoLibraryAddUsageDescription`](https://developer.apple.com/documentation/bundleresources/information-property-list/nsphotolibraryaddusagedescription)).
  - `ios/App/Info.plist` currently has **no** `NSPhotoLibraryAddUsageDescription` entry; adding localized English and German strings (`InfoPlist.strings` / `InfoPlist.xcstrings`) is mandatory before shipping PNG sharing on iOS.

### Android

- **Intent shape** ([Android Developers: Send simple data to other apps](https://developer.android.com/training/sharing/send)):
  ```kotlin
  val send = Intent(Intent.ACTION_SEND)
      .setType("image/png")
      .putExtra(Intent.EXTRA_STREAM, qrPngUri)
      .putExtra(Intent.EXTRA_TITLE, header)
      .apply {
          clipData = ClipData.newUri(context.contentResolver, header, qrPngUri)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
  val chooser = Intent.createChooser(send, null)
  ```
  - `EXTRA_STREAM` delivers the `content://` URI to receiving apps (WhatsApp, Telegram, Instagram, Messages, Google Photos, Nearby/Quick Share).
  - `clipData` + `FLAG_GRANT_READ_URI_PERMISSION` grants read access to both the Android Sharesheet preview (Android 10+ renders the PNG thumbnail and `EXTRA_TITLE` in the header) and whichever target app the person picks.
  - Do **not** mix `EXTRA_TEXT` with `image/png` unless specifically tested across target apps, as several chat/social targets ignore or drop `EXTRA_TEXT` when `EXTRA_STREAM` is an image.
- **Reusing `CoverProvider` vs. a sibling directory:**
  - `android/app/src/main/kotlin/de/boppin/CoverProvider.kt` already implements everything Android needs for `content://` image sharing (`exported="false"`, `grantUriPermissions="true"`, `getType()` returning `"image/png"`, `openFile()` read-only, `query()` returning `OpenableColumns.DISPLAY_NAME` and `OpenableColumns.SIZE`), with zero AndroidX `FileProvider` dependency needed.
  - **Two small repo-specific caveats to adjust when reusing `CoverProvider`:**
    1. `CoverProvider.NAME` currently matches only `[A-Za-z0-9]*\.(jpg|png|webp)` (no hyphens or prefixes like `qr-`), and `SharedCover.cleanupOld()` deletes every other file in `cacheDir/shared-covers/`. Either allow a clean prefix/subfolder (e.g. `qr/<id>.png` or `[A-Za-z0-9_-]+\.png`) and keep cover cleanup scoped to cover files so sharing a cover preview and a QR PNG do not delete each other's cached file while the chooser is open.

### Web (`boppin.de`)

- **Web Share path (when `navigator.canShare?.({ files: [file] })` is true):**
  ```ts
  const file = new File([blob], filename, { type: "image/png" });
  await navigator.share({ files: [file] });
  ```
  - **Transient user activation is load-bearing:** `navigator.share()` must be called while the click's transient activation is still active; otherwise WebKit/Safari rejects with `NotAllowedError` ([W3C Web Share API](https://www.w3.org/TR/web-share/), [MDN: `Navigator.share()`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share)).
  - **Implication for async PNG composition:** If generating the PNG requires fetching the album cover over the network (CORS-enabled) or slow canvas work after the tap, Safari can expire the user gesture before `navigator.share()` runs. Mitigations:
    - Render from an already-loaded image / synchronous canvas draw (`canvas.toBlob` is fast when pixels are already in memory), or pre-render the `Blob`/`File` as soon as the Share menu opens (or when the sleeve cover finishes loading) so tapping "Share as QR code" calls `navigator.share({ files: [file] })` immediately inside the click handler.
  - Catch `AbortError` silently (user cancelled the share sheet); if `NotAllowedError` or another error occurs, fall back gracefully to downloading the PNG.
- **Download fallback (desktop browsers / Firefox / `canShare` false):**
  ```ts
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  ```
  - Uses standard `<a download>` and `URL.createObjectURL` ([MDN: `<a>` `download`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a#download), [MDN: `URL.createObjectURL()`](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static)). Delaying `revokeObjectURL` (rather than revoking synchronously on the next line) avoids breaking downloads in Safari/WebKit.

---

## Summary of implementation-shaping facts

1. **Choose an in-app Share menu on all three platforms** — OS share-sheet custom actions are impossible on Web, unsupported on Android 12–13 (`minSdk 31` vs `ChooserAction`'s API 34), and force an awkward two-sheet hop on iOS and Android 14+.
2. **iOS:** Use SwiftUI `Menu` with `Button` items presenting `UIActivityViewController` via `.sheet(item:)` (not `ShareLink` inside `Menu`), share a temporary `.png` file `URL` (with `UIActivityItemSource` + `LPLinkMetadata`), and **add `NSPhotoLibraryAddUsageDescription` to `ios/App/Info.plist`**.
3. **Android:** Use Material 3 `DropdownMenu` anchored to the Share `IconButton`, share via `ACTION_SEND` (`image/png`) + `EXTRA_STREAM` + `ClipData` + `FLAG_GRANT_READ_URI_PERMISSION` + `EXTRA_TITLE`, and reuse `CoverProvider` (updating its filename pattern / cleanup isolation).
4. **Web (`boppin.de`):** Use a native HTML `popover="auto"` menu; feature-detect `navigator.canShare?.({ files: [probe] })`; pass `{ files: [file] }` alone (no `url`/`text`); pre-build or synchronously build the `File` so Safari's transient user activation never expires; fall back to `<a download>` on desktop/unsupported browsers.
