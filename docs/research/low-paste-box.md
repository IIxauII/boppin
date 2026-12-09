# What does each platform give a Paste box that rests low and rides the keyboard?

Research for [#248](https://github.com/IIxauII/boppin/issues/248), part of the map in [#247](https://github.com/IIxauII/boppin/issues/247). Checked on 2026-12-09. Findings only: nothing here is a decision.

**Question.** What does each platform give a Paste box that rests in the lower part of the screen, stays above the keyboard while someone types, and shows up to five Suggestions? Platforms: the iOS boppin app (SwiftUI, iOS 26 and up, iPhone only), the Android boppin app (Jetpack Compose with Material 3, Android 8 and up, target SDK 37, per [#53](https://github.com/IIxauII/boppin/issues/53)), and boppin.de in a phone browser.

Every claim carries one label:

- **documented**: the platform owner's own page, video or spec says so. Linked.
- **reported**: someone else says so (a forum post, a bug report, a press article, a compatibility table). Linked, with who said it.
- **inferred**: reasoned from documented facts, or from this repo's code.
- **device**: must be confirmed on a phone. See [Device checklist](#device-checklist).

Nothing here was run on a phone, a simulator, an emulator or a phone browser.

How the sources were read: Apple's and Android's documentation, the HIG and Safari's release notes as raw text. The WWDC transcripts, MDN, Chrome's pages, web.dev, the CSS draft, WebKit's bug tracker, the forums, caniuse, Material's library page and Google's help and blog pages through a fetch tool that pulls text out with a small model, so a quote from those may differ from the page by a word.

## Answer in short

- **Both boppin apps can hold the Paste box low and have it ride the keyboard with documented layout tools.** iOS: the keyboard is a safe area that SwiftUI avoids by default, so a bar set with `safeAreaInset` or `safeAreaBar` sits above it (the default is documented; that such a bar rides is **inferred**). Android: `imePadding()` with `adjustResize`.
- **boppin.de cannot do the same with CSS alone in Safari on iPhone today.** The keyboard there shrinks only the visual viewport. `position: fixed`, `dvh` and the page's layout do not move. A box that rides the keyboard needs script on the Visual Viewport API, which had open bugs in iOS 26 after the keyboard closes. Chrome on Android can do it with one viewport setting, `interactive-widget`. Safari gets that setting in 27.3, a beta since 2026-12-07; every iPhone on an older Safari still needs the script.
- **A box that moves to the top on focus, with the Suggestions below it, needs no keyboard geometry on any build.** It is today's layout once the box is focused. Only the resting place and the move are new.
- **Apple's guidance now favours search at the bottom.** A bottom toolbar search field "animates into a search field above the keyboard". Material's guidance keeps the search bar at the top and opens a full-screen view with the results below the field.
- **The system's own bottom search on iOS is a different control.** It gives the reach and the motion for free, but it is the system's glass search field in a toolbar: not the Paste box's look, and no place for "bopping" or the record in it.
- **Five Suggestions and the box need about 370 pt above the keyboard** (from the sizes in this repo's code). On a small phone or at a large text size that room is not there, so the Suggestions must scroll in either pattern, as they do today.

## Layout patterns a prototype could draw

| Pattern | iOS boppin app | Android boppin app | boppin.de in a phone browser |
|---|---|---|---|
| **A. Rests low, rises with the keyboard, Suggestions above the box** | Yes. Box in `safeAreaInset(edge: .bottom)` or `safeAreaBar`, or placed by hand from the keyboard's frame (`Keyboard.swift` reads it already). Suggestions in the content above. Animation with the keyboard: **device**. | Yes. Box at the bottom with `imePadding()`, `adjustResize` in the manifest. Animated back to API 21 per the docs; Android 8 to 10: **device**. | Chrome on Android: yes, with `interactive-widget=resizes-content`. Safari on iPhone: the same from 27.3 (beta); before that only with script on `visualViewport`, with lag while the keyboard moves and iOS 26 bugs after it closes: **device**. |
| **B. Rests low, moves to the top on focus, Suggestions below** | Yes. A focus state changes the box's place; the Suggestions panel stays as it is. | Yes. Same with a focus state. Or Material's `SearchBar` with `ExpandedFullScreenSearchBar`, which is this pattern in Material's look. | Yes. A class on focus; the Suggestions' height cap from `visualViewport` exists already. Safari scrolling the page as the box takes focus: **device**. |
| **C. The system's own bottom search** | Yes, and only here: `.searchable` in a `NavigationStack`, with `.searchSuggestions`. System look. | No bottom search in Material 3. Its search bar is a top component. | None. |
| **D. Rests low and stays low, keyboard covers the screen below it, Suggestions above** (no riding: the box must rest above where the keyboard ends) | Yes, with `.ignoresSafeArea(.keyboard)` as today. | Yes, without `imePadding()`. | Yes by default: nothing moves. But Safari may scroll the page to show the focused box: **device**. |

Pattern D only keeps the box clear of the keyboard if it rests above the keyboard's top edge, which is about the middle of the screen (**inferred**; keyboard heights are not published). That is not "low".

## iOS (SwiftUI, iOS 26 and up, iPhone only)

### Documented

- **The keyboard is a safe area, and SwiftUI avoids it by default.** "By default, the SwiftUI layout system sizes and positions views to avoid certain safe areas. This ensures that system content like the software keyboard or edges of the device don't obstruct your views." ([`ignoresSafeArea(_:edges:)`](<https://developer.apple.com/documentation/swiftui/view/ignoressafearea(_:edges:)>), [`SafeAreaRegions.keyboard`](https://developer.apple.com/documentation/swiftui/safearearegions/keyboard)). Today's `PasteScreen` turns this off with `.ignoresSafeArea(.keyboard)`, so nothing moves.
- **`safeAreaInset(edge:)`** anchors a view to an edge and insets the content by its size, iOS 15 and up ([docs](<https://developer.apple.com/documentation/swiftui/view/safeareainset(edge:alignment:spacing:content:)>)). **`safeAreaBar(edge:)`** is the iOS 26 form: the same, and it "extends the edge effect of any scroll views affected by the inset safe area" ([docs](<https://developer.apple.com/documentation/swiftui/view/safeareabar(edge:alignment:spacing:content:)>)). Neither page mentions the keyboard.
- **The keyboard layout guide is UIKit only.** `UIView.keyboardLayoutGuide` (iOS 15 and up) "tracks the keyboard's position in your app's layout"; with the keyboard away it sits at the bottom safe area ([docs](https://developer.apple.com/documentation/uikit/uiview/keyboardlayoutguide), [guide](https://developer.apple.com/documentation/uikit/adjusting-your-layout-with-keyboard-layout-guide)). The HIG asks for it: "Use the keyboard layout guide to make the keyboard feel like an integrated part of your interface" ([Virtual keyboards](https://developer.apple.com/design/human-interface-guidelines/virtual-keyboards)). SwiftUI has no modifier for it.
- **The keyboard's frame and timing can be read by hand.** [`keyboardWillChangeFrameNotification`](https://developer.apple.com/documentation/uikit/uiresponder/keyboardwillchangeframenotification) carries the end frame and the animation's duration: "You can use this value to match the animation of the keyboard in your own animations" ([duration key](https://developer.apple.com/documentation/uikit/uiresponder/keyboardanimationdurationuserinfokey)). The frame is in the screen's coordinates, not the window's.
- **The system's bottom search.** On iPhone with iOS 26, `.searchable` puts the search field "at the bottom of the display"; the system may shrink it to a button, and a tap shows "a full-width search field ... above the keyboard" ([WWDC25, Build a SwiftUI app with the new design](https://developer.apple.com/videos/play/wwdc2025/323/)). It can be placed with `DefaultToolbarItem(kind: .search, placement: .bottomBar)` ([docs](<https://developer.apple.com/documentation/swiftui/defaulttoolbaritem/init(kind:placement:)>)) and shrunk with [`searchToolbarBehavior(.minimize)`](<https://developer.apple.com/documentation/swiftui/view/searchtoolbarbehavior(_:)>). Suggestions come from [`searchSuggestions`](<https://developer.apple.com/documentation/swiftui/view/searchsuggestions(_:)>), which takes any view on iOS and "presents the suggestion views as a list of choices".
- **What the HIG says about reach.** "Place search at the bottom if there's room ... Search at the bottom is useful in any situation where search is a priority, since it keeps the search experience easy to reach." A bottom toolbar field "animates into a search field above the keyboard". "Place search at the top when it's important to defer to content at the bottom of the screen" ([Search fields](https://developer.apple.com/design/human-interface-guidelines/search-fields), changed 2025-06-09 and 2026-06-08). Apple's 2026 design talk calls the bottom toolbar "the most ergonomic position" and says an inline field "remains at the top when active" ([WWDC26, Design intuitive search experiences](https://developer.apple.com/videos/play/wwdc2026/292/)).
- **Other pieces.** [`scrollDismissesKeyboard`](<https://developer.apple.com/documentation/swiftui/view/scrolldismisseskeyboard(_:)>) puts the keyboard away on a drag (the Suggestions panel uses it). [`ToolbarItemPlacement.keyboard`](https://developer.apple.com/documentation/swiftui/toolbaritemplacement/keyboard) puts items "above the software keyboard when present, or at the bottom of the screen when a hardware keyboard is attached". It belongs to the keyboard, so it cannot hold a box that rests while nothing has focus (**inferred**).

### Works only there

- The bottom toolbar search with its move above the keyboard (pattern C). It needs a `NavigationStack` toolbar. `PasteScreen` avoids a toolbar today because its navigation bar pushes the Paste box down (comment in `ios/App/PasteScreen.swift`).
- `safeAreaBar` and its scroll edge effect under a low box.
- The keyboard as a safe area: a bar at the bottom should ride the keyboard with no code of its own (**inferred** from the documented default; **device**).

### Unreliable

- **The keyboard safe area can stay stuck after the keyboard leaves** (**reported**, [Apple Developer Forums 804413](https://developer.apple.com/forums/thread/804413)). Developers report on iOS 26 that a view under `.safeAreaInset(edge: .bottom)` stays shifted up as if the keyboard were still there: with Reduce Motion and Prefer Cross-Fade Transitions on (FB20749624), and after a rotation with a focused field (FB24706384). An Apple DTS engineer answered in September 2026 that the reports reached engineering and asked whether iOS 27 beta fixes it. No fix is confirmed there. The app is portrait on iPhone, so the Reduce Motion case is the one that matters.
- **Scrolling content above a bottom bar when the keyboard opens** (**reported**, [forum 811057](https://developer.apple.com/forums/thread/811057), one developer, no answer): a `List` above a `safeAreaBar` field did not scroll its last rows clear of the keyboard.
- **`Keyboard.swift` assumes the screen's points are the window's.** From iOS 27 an iPhone app can be resized, in iPhone Mirroring or on an iPad ([WWDC26, What's new in SwiftUI](https://developer.apple.com/videos/play/wwdc2026/269)). There the keyboard's screen frame needs converting (**inferred** from the notification's page above).
- Where `searchSuggestions` draws its list when the field is at the bottom is not written down (**device**).

### Confirm on a device

- That a box in `safeAreaInset` or `safeAreaBar` moves with the keyboard in one motion, and comes back when it leaves, with Reduce Motion on and off.
- That a box placed by hand from the keyboard notification matches the keyboard's motion.
- How five Suggestions above a riding box fit on the smallest iPhone and at the largest text size. Rows are 56 pt at least and grow with the text; the box is 64 pt.

## Android (Jetpack Compose, Material 3, Android 8 and up)

Toolkit and versions from [#53](https://github.com/IIxauII/boppin/issues/53): Compose with Material 3, `minSdk` 26, target SDK 37. Compose Material 3 is at 1.5.0 stable ([releases](https://developer.android.com/jetpack/androidx/releases/compose-material3), updated 2026-12-02).

### Documented

- **Edge-to-edge is not a choice.** It is enforced from target SDK 35 on Android 15, and the opt-out is gone from target SDK 36 ([Android 15](https://developer.android.com/about/versions/15/behavior-changes-15#edge-to-edge), [Android 16](https://developer.android.com/about/versions/16/behavior-changes-16)). For older versions call `enableEdgeToEdge()` ([Set up edge-to-edge](https://developer.android.com/develop/ui/compose/system/setup-e2e)).
- **The keyboard arrives as an inset.** Set `android:windowSoftInputMode="adjustResize"`: "This setting allows your app to receive IME insets". Without the setup the app might "not animate its content synchronously with on-screen keyboard (IME) transitions" (same page).
- **`Modifier.imePadding()`** pads a composable by the keyboard's height; `WindowInsets.ime`, `imeAnimationSource` and `imeAnimationTarget` give the height now, before and after the animation ([About window insets](https://developer.android.com/develop/ui/compose/system/insets), [Set up window insets](https://developer.android.com/develop/ui/compose/system/insets-ui)). "All of these inset types are animated automatically with IME animations backported to API 21."
- **Insets are consumed down the tree**, so `imePadding()` and the navigation bar's padding do not add up twice. Where a parent consumed them wrongly, `Modifier.fitInside` with `WindowInsetsRulers.Ime` places a bottom element by the keyboard's edge ([About WindowInsetsRulers](https://developer.android.com/develop/ui/compose/system/evaluate-rulers)).
- **`imeNestedScroll()`** opens and closes the keyboard with a scroll at the bottom of a list ([Use keyboard IME animations](https://developer.android.com/develop/ui/compose/system/keyboard-animations)).
- **`Scaffold` does not apply insets to its content**; the screen does ([Use Material 3 insets](https://developer.android.com/develop/ui/compose/system/material-insets)).
- **Material's search bar is a top component.** Compose: `SearchBar` is the collapsed field, and `ExpandedFullScreenSearchBar` "is displayed in a new full-screen dialog" with the results below the field; `ExpandedDockedSearchBar` is a popup for larger screens; `AppBarWithSearch` "ensures that the search bar remains at the top of the screen" ([guide](https://developer.android.com/develop/ui/compose/components/search-bar), [SearchBar](https://developer.android.com/reference/kotlin/androidx/compose/material3/SearchBar.composable), [ExpandedFullScreenSearchBar](https://developer.android.com/reference/kotlin/androidx/compose/material3/ExpandedFullScreenSearchBar.composable), [AppBarWithSearch](https://developer.android.com/reference/kotlin/androidx/compose/material3/AppBarWithSearch.composable)). Google's Material library for Android calls the search bar "a persistent and prominent search field at the top of the screen" and the search view "a full-screen modal" ([Search.md](https://github.com/material-components/material-components-android/blob/master/docs/components/Search.md)). Neither names a bottom placement. Material's own guideline page ([m3.material.io](https://m3.material.io/components/search/guidelines)) could not be read from here: it needs a browser.
- **Android 17 does not bring the keyboard back after a rotation the app does not handle** ([Android 17 changes for all apps](https://developer.android.com/about/versions/17/behavior-changes-all)).

### Works only there

- One modifier, `imePadding()`, makes a bottom box ride the keyboard, animated by the toolkit.
- `ExpandedFullScreenSearchBar`: a ready-made "field goes to the top, results below" (pattern B), in Material's look.

### Unreliable

- **Android 8 to 10 have no platform call for a keyboard animation.** Android's Views page says that on Android 10 "the text field and content of the app snap into place" and that the synchronized animation is "in Android 11 (API level 30) and higher" ([Software keyboard](https://developer.android.com/develop/ui/views/layout/sw-keyboard)). The Compose page says its insets are animated back to API 21. How smooth that is on Android 8 to 10 is **device**.
- **Keyboards differ.** Height, a suggestion strip, a floating or split keyboard and one-handed modes are the keyboard app's choice (**inferred**; the inset is whatever the keyboard reports).
- The guide page still calls `SearchBar` experimental; the reference page for `ExpandedFullScreenSearchBar` carries no experimental mark at 1.5.0. Check at build time.
- Whether `ExpandedFullScreenSearchBar` grows well out of a `SearchBar` that rests low is not written down (**device**).

### Confirm on a device

- A riding box on the Android 8 emulator and on a current phone, with gesture and three-button navigation.
- Five Suggestions above the box with Gboard's suggestion strip showing.
- There is no Android boppin app to try this in yet.

## boppin.de in a phone browser

boppin.de today: `viewport-fit=cover`, a `100dvh` page, the record in a fixed `.deck`, the Suggestions as an absolute panel under `.field`, their height capped from `visualViewport` (`website/src/layout.ts`, `styles.ts`, `suggestions.ts`). The Paste box has `autofocus`.

### Documented

- **Two viewports.** "User-interface features like the on-screen keyboard (OSK) can shrink the visual viewport without affecting the layout viewport" ([MDN, VisualViewport](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport)). The Visual Viewport API gives the visible height and offset with `resize` and `scroll` events, in all browsers since August 2021 (same page).
- **The default in Safari on iPhone and in Chrome on Android (108 and up): only the visual viewport shrinks.** Then "the computed values for viewport-relative units remain the same" and "elements that use `position: fixed` remain in place and can be obscured by the OSK" ([Chrome, Viewport resize behavior](https://developer.chrome.com/blog/viewport-resize-behavior)).
- **`dvh` does not follow the keyboard.** "The on-screen keyboard ... is not considered part of the UA UI. Therefore it does not affect the size of the viewport units" ([web.dev, viewport units](https://web.dev/blog/viewport-units)).
- **`interactive-widget` in the viewport meta tag** picks the behaviour: `resizes-visual` (default), `resizes-content` (the page's viewport shrinks too, so fixed elements and viewport units follow the keyboard), `overlays-content` ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport), [CSS Viewport draft](https://drafts.csswg.org/css-viewport/)).
- **The VirtualKeyboard API** (`navigator.virtualKeyboard.overlaysContent`, `env(keyboard-inset-height)`) lets CSS lay out around the keyboard. Chromium 94 and up only; not Safari, not Firefox ([Chrome](https://developer.chrome.com/docs/web-platform/virtual-keyboard), [MDN](https://developer.mozilla.org/en-US/docs/Web/API/VirtualKeyboard_API)).
- **Following the keyboard by script has a known cost.** MDN's own example fixes a bar to the visual viewport and warns: "emulating `position: device-fixed` in this way can result in the fixed element flickering during scrolling" (VisualViewport page above).
- **Chrome on Android draws under the gesture bar** from version 135 when the page sets `viewport-fit=cover`, as boppin.de does; a bottom element then needs `env(safe-area-inset-bottom)` ([Chrome, edge-to-edge](https://developer.chrome.com/docs/css-ui/edge-to-edge)).
- **Safari on iOS 26 keeps `bottom: 0` above its floating controls.** A WebKit engineer: "we chose to have bottom:0 be above the controls" ([WebKit bug 297779](https://bugs.webkit.org/show_bug.cgi?id=297779), comment of 2025-10-01).

### Works only there

- Chrome on Android (and other Chromium browsers): `interactive-widget=resizes-content` or the VirtualKeyboard API make a riding box a matter of CSS.
- Safari on iPhone up to 27.2: neither. **reported**: caniuse, from MDN's data, lists `interactive-widget` as supported in Chrome for Android, Firefox for Android and Samsung Internet, and not in Safari on iOS up to 27.2 ([caniuse](https://caniuse.com/mdn-html_elements_meta_name_viewport_interactive-widget)).
- **Safari 27.3 adds it** (**documented**): "Added support for the `interactive-widget` key in the viewport `<meta>` tag, with the values `resizes-visual`, `resizes-content`, and `overlays-content`, to control how the page responds when the on-screen keyboard appears" ([Safari 27.3 beta release notes](https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes), released 2026-12-07 for iOS 27.3 beta). It is a beta, and iPhones on iOS 26 or on iOS 27.0 to 27.2 do not have it. The release notes for 26.1 to 26.6 and 27.0 to 27.2 do not name it.

### Unreliable

- **The visual viewport after the keyboard closes on iOS 26.** WebKit bug [300523](https://bugs.webkit.org/show_bug.cgi?id=300523) (opened 2025-10-10, still open on 2026-10-01): Safari "shifts the viewport upward when scrolling or closing the keyboard" on iPhones with a Dynamic Island; a WebKit engineer said it "should be fixed" in iOS 26.1 beta, and a later comment reports a like problem on iOS 26.6.2 in an in-app browser. **reported**: developers on [Apple's forum](https://developer.apple.com/forums/thread/800125) saw `visualViewport.height` stay smaller than `window.innerHeight` after the keyboard closed, with mixed word on 26.1. Safari 26.1's notes list "Fixed a bottom gap appearing on layouts with viewport-sized fixed containers on iOS" ([Safari 26.1](https://developer.apple.com/documentation/safari-release-notes/safari-26_1-release-notes)).
- **When the `resize` event comes relative to the keyboard's motion** is not specified. A box moved by script may trail the keyboard (**device**).
- **`dvh` itself updates late**: "The values for the dynamic viewport do not update at 60fps" (web.dev page above). The record's place hangs on `100dvh`.
- **`interactive-widget=resizes-content` moves more than the box.** With it "the computed values for viewport-relative units shrink" (Chrome's page above). The record's size and place are computed from `100dvh` (`--d` and `--y` in `website/src/styles.ts`), so the record would shrink and jump when the keyboard opens unless that changes (**inferred**).
- **In-app browsers** (a chat app's web view) run the same engines with their own toolbars. The bugs above name them.
- Not checked against a primary source: that `autofocus` does not raise the keyboard on a phone, and that Safari scrolls the page to bring a focused field into view. Both matter for where the box is when the keyboard opens (**device**).

### Confirm on a device

- Safari on iOS 26 and 27, and Chrome on Android: a box moved by `visualViewport` script while the keyboard opens and closes, and after it closes.
- Pattern B in Safari: that the page is not left scrolled when the box takes focus low and then moves up.
- The same in an in-app browser, since bop links are opened from chats.

## What well-known system apps do

**iOS, documented by Apple**

- **Settings, Mail, Notes**: search in the bottom toolbar; a tap "animates into a search field above the keyboard" (HIG, Search fields). Mail's field narrows beside other buttons; with more than two it starts as a button (WWDC26 talk).
- **Stocks, Wallet**: search at the top, because the bottom holds a sheet or the passes (WWDC26 talk; HIG).
- **Apps with a search tab** (Health, Apple TV): "a search field takes the place of the tab bar"; a tap brings up the keyboard (WWDC25 talk). With the button style, "the keyboard immediately appears with the search field above it" (HIG).
- In all of these the results fill the screen above the field. That is pattern A or C.

**iOS, not sourced** (**inferred** from use; Apple's user guide pages could not be read from here)

- Safari's address bar rests at the bottom, rises with the keyboard, and lists its suggestions above it.
- Spotlight's field sits above the keyboard with results above it.
- Maps keeps its field in a bottom sheet; on focus the sheet rises, the field ends near the top and results list below it. That is pattern B.

**Android**

- **Material apps**: field at the top, a tap opens a full-screen search view with suggestions below the field (**documented**, Compose and Material pages above). That is pattern B from a top start.
- **Pixel home screen**: "The search bar at the bottom of your home screen" (**documented**, [Pixel Phone Help](https://support.google.com/pixelphone/answer/15629302)). **reported** by the press in December 2025 ([9to5Google](https://9to5google.com/2025/12/16/pixel-launcher-search-google-app/), [Android Central](https://www.androidcentral.com/phones/google-pixel/pixel-launcher-replaces-search-with-google-search)): a tap now opens the Google app's full-screen search. Where the field ends is not sourced.
- **Chrome**: the address bar can be moved to the bottom since June 2025, because "one address bar position may feel more comfortable than the other" (**documented**, [Google](https://blog.google/products-and-platforms/products/chrome/address-bar-position-change/)). What it does on focus is not in the post.

## What this means for a prototype

- **Pattern A is native on both boppin apps and costly on boppin.de.** With "every build alike by default", the web is the build that would differ or carry the script, until Safari 27.3 or later is what iPhones run.
- **Pattern B is the one all three builds can make the same way**, and it keeps the Suggestions under the box, as the glossary says ("shown under the paste box"). It costs a move on every focus.
- **Pattern C is iOS only** and gives up the Paste box's look.
- With the Suggestions above the box (A), the order needs a pick: best match next to the box, or at the top. A screen reader's order needs a pick too. Neither is a platform limit.
- Room for five Suggestions (**inferred** from `SuggestionsPanel.swift` and `styles.ts`): five rows of 56 and the panel's padding are 292; with the gap and the box about 370. Keyboard heights are not published by either platform; measure them.

## Device checklist

1. iOS 26 and 27, smallest and a large iPhone: box in `safeAreaInset`/`safeAreaBar`, keyboard up and down, Reduce Motion with Prefer Cross-Fade Transitions on and off.
2. iOS: a box placed by hand from the keyboard notification, same cases.
3. iOS: five Suggestions above a riding box at the largest text size.
4. Android 8 emulator and a current phone: `imePadding()` on a bottom box, both navigation modes, Gboard with its strip.
5. Safari on iOS 26 and 27, Chrome on Android, one in-app browser: a script-moved box (A) and a box that moves up on focus (B); after the keyboard closes, is anything left shifted or scrolled? On iOS 27.3 beta: the same box with `interactive-widget=resizes-content` and no script.
6. Safari and Chrome: does `autofocus` raise the keyboard on the landing page?

The iOS cases can be seen in a throwaway PR with the `screens` label (simulator video). The simulator shows layout, not a thumb's reach.

## Not covered

- boppin.de at desktop width: no on-screen keyboard there.
- The motion between a paste and the Bop page (the map's second change).
- iOS 27's new SwiftUI API beyond the two WWDC26 talks named above: the app builds for iOS 26 and up.
- Foldables and tablets on Android beyond what #53 says.
