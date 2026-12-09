# What can carry the record into the Bop page's sleeve

Research for #249, "What can carry one record from the wait into the Bop page's sleeve on each platform?",
a ticket of the map #247. Every source was read on **2026-12-09**; each claim links one.

The motion: on the first screen the record sits behind the Paste box. On a paste or a picked Suggestion it
comes to the front and centre and turns as the wait, in place of "bopping" in the Paste box. When the bop
lands, the same record goes into the Bop page's sleeve as one motion, its label becoming the cover. A refusal
sends it back.

How to read it: "documented" means the vendor's page, spec or session says it; "inferred" means my
conclusion from those. **Nothing here was run**: no simulator, no device, no browser. What only a run can
settle is listed per platform and again at the end.

Words: "the record" is `TurningRecord` in the iOS boppin app and `.disc` on boppin.de; "the sleeve" is `Sleeve`
and `.cover`. "The flight" is the record's move from the wait into the sleeve. "A shared element" is a
toolkit's feature that draws one element moving between two screens.

## In short

| Way | iOS boppin app | Android boppin app | boppin.de |
|---|---|---|---|
| The platform's shared element across the two screens | **No**: SwiftUI has none for a push. Zoom morphs the whole Bop page, a custom navigation transition can't be written | **Build this**: `sharedElement` across two destinations, stable since Compose Animation 1.10 | **Build this**: a cross-document view transition; a plain navigation where it is missing |
| One record drawn above the navigation, moved by the app | **Build this**: one `TurningRecord` over the `NavigationStack`, handed to the Bop page's own record at the end | Works, undocumented, back is by hand. Not needed | Not possible across two documents |
| No navigation for the motion: both screens as states of one screen or one document | No: gives up the system's back swipe and back button | No: gives up the system's predictive back | No: the Bop page must be swapped in by script, with Back, focus and its scripts by hand |
| The wait on the first screen (record to the front and centre, back on a refusal) | Plain SwiftUI animation inside the Paste screen | Plain Compose animation inside the first screen | A CSS transition on `.deck`; no view transition |

What holds on all three, and constrains a prototype most:

1. **No platform carries the turning angle.** Each screen or document draws its own record. iOS and Android keep
   the angle by having both records ask one turntable held above the screens. boppin.de must pass the angle
   from one document to the next itself, or let the old record's still picture fade into the new turning one.
2. **The flying record is drawn above the page on all three** (an overlay on iOS and Android, the view
   transition layer on the web). Ending *behind* the sleeve takes one more step each: a mask on iOS, the sleeve
   lifted into the overlay above the record on Android, a transition name on the sleeve on boppin.de.
3. **The refusal never meets the flight.** The answer is known before the navigation starts, so a refusal only
   reverses the wait's own animation on the first screen. All three reverse a running animation from where it is.
4. **The back gesture stays the platform's own** only when the navigation stays the platform's own. That rules
   out the "one screen" way everywhere.
5. **Reduce Motion is the build's job for this motion on iOS and boppin.de.** Android's Compose ends its
   animations on its own when animations are removed, except a turning loop written by hand.
6. **The wait must not be told by motion alone**: with Reduce Motion the record stands still today, so once
   "bopping" leaves the Paste box something else has to say a paste is converting.

## iOS boppin app (SwiftUI, iOS 26 and up)

Today: `PasteScreen` holds the `NavigationStack`. The record is a background of the Paste screen. The Bop page
is pushed with `navigationDestination(isPresented:)` when the bop lands, and draws a second `TurningRecord`
behind `Sleeve`. Each `TurningRecord` owns its `Turntable` as `@State`, so a new record starts at 0 degrees.

### The ways

**1. `matchedGeometryEffect` across the push: no.**

- Documented: it links geometry, not drawing. "The `matchedGeometryEffect()` modifier only arranges for the
  geometry of the views to be linked, not their rendering", and the two views are still two views
  ([matchedGeometryEffect](https://developer.apple.com/documentation/swiftui/view/matchedgeometryeffect(id:in:properties:anchor:issource:))).
- Nothing in Apple's documentation says it works between a screen and the screen pushed over it. A developer
  forum question asking exactly this has no answer from Apple
  ([thread 757710](https://developer.apple.com/forums/thread/757710), not a primary source).
- Inferred: the system's push draws the Bop page sliding in as a whole, so no single record crosses.
- It does fit **inside one screen**: the wait on the Paste screen, and a Claimed link's wait, where
  `ClaimedLinkScreen` switches from the turning record to the Bop page as states of one screen with no push.

**2. The zoom navigation transition: no.**

- Documented: `.navigationTransition(.zoom(sourceID:in:))` with `matchedTransitionSource(id:in:)`, iOS 18 and
  up, "zooms the appearing view from a given source view"
  ([zoom](https://developer.apple.com/documentation/swiftui/navigationtransition/zoom(sourceid:in:))). The
  whole appearing view: "the cell you tap morphs into the incoming view"
  ([WWDC24, Enhance your UI animations and transitions](https://developer.apple.com/videos/play/wwdc2024/10145/)).
  The record would grow into the Bop page, not go into its sleeve.
- It is interactive and can be interrupted, and a push that is interrupted always turns into a pop (same
  session).
- Reported, not documented: on iOS 26.0 to 26.4 the source view vanishes after a zoom is interrupted by a back
  swipe. An Apple DTS engineer answered "This is a known issue" in March 2026; no fix is confirmed in the thread
  ([thread 796805](https://developer.apple.com/forums/thread/796805); the reports are developers', not Apple's).
  The source here would be the Paste screen's record.

**3. A custom navigation transition: not possible.**

- Documented: `NavigationTransition` lists no requirements, only the built-in `automatic`, `zoom` (iOS 18),
  `crossFade` and `AnyNavigationTransition` (both iOS 27)
  ([NavigationTransition](https://developer.apple.com/documentation/swiftui/navigationtransition),
  [crossFade](https://developer.apple.com/documentation/swiftui/navigationtransition/crossfade)).
- Apple's engineers, WWDC26: "it's not possible to create a custom transition. The protocol navigation
  transition is publicly empty"
  ([SwiftUI Group Lab](https://developer.apple.com/videos/play/wwdc2026/8120/)). An Apple Frameworks Engineer
  names only the two new APIs for iOS 27 ([thread 832759](https://developer.apple.com/forums/thread/832759)).
- The same lab on what does work: custom transitions are "quite fun and easy to build ... for your own SwiftUI
  views if they're not on top of a navigation stack".

**4. UIKit's navigation controller with a custom animator: possible, not worth it.**

- Documented: `navigationController(_:animationControllerFor:from:to:)` and
  `navigationController(_:interactionControllerFor:)`
  ([UINavigationControllerDelegate](https://developer.apple.com/documentation/uikit/uinavigationcontrollerdelegate)).
- Inferred cost: the `NavigationStack` goes, with its `navigationDestination`s for the Bop page, Settings and
  Claimed links, and the back gesture needs an interaction controller of our own in place of iOS 26's.

**5. One record drawn above the `NavigationStack`: build this.**

How it goes:

- `TurningRecord` takes its `Turntable` from outside. One `Turntable` then serves the Paste screen's record,
  the flying record and the Bop page's record, so the angle never jumps when one takes over from another at
  the same frame. This is a change to our own code, no API is involved.
- The wait happens inside the Paste screen: its record moves to the front and centre with `withAnimation`.
- When the bop lands, the push runs as the system's own. A record in an `.overlay` on the `NavigationStack`
  takes over at the waiting record's frame and animates to the frame of the Bop page's record. The Bop page
  reports that frame with `onGeometryChange` in the global space
  ([onGeometryChange](https://developer.apple.com/documentation/swiftui/view/ongeometrychange(for:of:action:)),
  iOS 16 and up) into a shared `@Observable` object.
- At the end the overlay hides and the Bop page's own record shows, at the same frame and angle. From then on
  the record is part of the page: behind the sleeve, scrolling with it, moving with the back swipe.

What it can and can't do:

- **Angle**: kept, by the shared `Turntable`.
- **Crossing the push**: the record never crosses it; it is above it. Inferred, not documented: the pushed
  page's global frame is its final one from the start of the push, since the system slides the page as a whole.
  **Confirm on a simulator.** If it is not, the flight needs the frame worked out from the layout, or the push
  made without a slide (iOS 27's `.crossFade` behind `#available`; on iOS 26 a transaction with animations
  disabled, which Apple documents for views
  ([disablesAnimations](https://developer.apple.com/documentation/swiftui/transaction/disablesanimations)) but
  not for navigation).
- **Behind the sleeve**: an overlay is in front of everything. To read as going *into* the sleeve, the flying
  record is masked by the sleeve's reported frame, or the hand-over happens before the record reaches the
  sleeve's edge and the page's own record makes the last slide. A prototype picks.
- **Back gesture**: untouched. iOS 26 lets a person "swipe back anywhere within the content area", and brings
  the zoom's interruptible behaviour "to the standard navigation slide transition"
  ([WWDC25, Build a UIKit app with the new design](https://developer.apple.com/videos/play/wwdc2025/284/)).
  So a person can swipe back **during** the flight: the overlay must then hand over at once. The Paste screen's
  record must already be back at rest under the Bop page, since a back swipe shows the Paste screen beneath.
- **Refusal**: it arrives during the wait, before any push. Setting the state back inside `withAnimation`
  retargets the running animation: a spring keeps its velocity, a timing curve is combined with the old one
  ([WWDC23, Explore SwiftUI animation](https://developer.apple.com/videos/play/wwdc2023/10156/)).
- **The label becoming the cover**: `TurningRecord` already draws `label` when given one; the cover loads
  after the bop lands, so it can appear mid-flight or after. Our code, to be seen in a prototype.
- **A Screens run**: the record stands still there today so pictures compare; the flight must end at once
  there too. The run's video shows the motion.

**6. No push for the motion** (the Bop page as a state of the Paste screen): no. It makes way 1 work, but the
Maker's Bop page loses the system's back swipe and back button, which then have to be rebuilt by hand.

### Reduce Motion

- What the system does on its own: with Reduce Motion and Prefer Cross-Fade Transitions both on, a navigation
  controller's slides become dissolves; "If you're already using UIKit's UINavigationController, this work
  already comes for free"
  ([WWDC20, Make your app visually accessible](https://developer.apple.com/videos/play/wwdc2020/10020/)).
  Inferred: SwiftUI's `NavigationStack` gets the same; Apple's pages don't say so. It does nothing to an app's
  own animations.
- What it asks: "ensure your app or game responds by reducing automatic and repetitive animations, including
  zooming, scaling, and peripheral motion", and "Replacing transitions in x-, y-, and z-axes with fades"
  ([HIG, Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)). Also:
  "avoid using [motion] as the only way to communicate important information", and "Let people cancel motion"
  ([HIG, Motion](https://developer.apple.com/design/human-interface-guidelines/motion)).
- How the app reads it: `@Environment(\.accessibilityReduceMotion)`, "UI should avoid large animations"
  ([accessibilityReduceMotion](https://developer.apple.com/documentation/swiftui/environmentvalues/accessibilityreducemotion)).
  `TurningRecord` and both entry slides already read it.
- For this motion: no flight and no turning; the record is simply in the sleeve when the Bop page shows, or
  fades. What tells the wait then is for the spec.

### Works only here

- iOS 26's back swipe from anywhere in the content, and a push that can be interrupted at any moment.
- `.crossFade` as a push, iOS 27 only.

### Confirm on a simulator (a throwaway PR with the `screens` label)

- The pushed Bop page's reported global frame during the push, and that the hand-over shows no jump.
- A back swipe started during the flight.
- The system's slide running under the flying record: whether it reads as one motion or needs a push without
  a slide.
- Reduce Motion with and without Prefer Cross-Fade Transitions.
- How iOS 26 draws it: no test runs the boppin app on iOS 26 (`ios/CLAUDE.md`).

## Android boppin app (Jetpack Compose, Material 3, `minSdk` 26)

The spec (#53) names Jetpack Compose with Material 3, `minSdk` 26 and target SDK 37. **It names no navigation
library.** Read today: Compose Animation 1.13.1 is stable (2 December 2026), Navigation 3 is stable at 1.2.2,
and the older Navigation Compose "is in maintenance mode and will only receive critical fixes"
([Compose Animation releases](https://developer.android.com/jetpack/androidx/releases/compose-animation),
[Navigation 3 releases](https://developer.android.com/jetpack/androidx/releases/navigation3),
[Navigation releases](https://developer.android.com/jetpack/androidx/releases/navigation)).

### The ways

**1. A shared element across the two destinations: build this.**

- Documented and stable: "Shared transition APIs are stable in 1.10" (3 December 2025, same release page).
  Wrap the `NavDisplay` (Navigation 3) or `NavHost` in `SharedTransitionLayout`; give both records
  `Modifier.sharedElement(rememberSharedContentState(key), animatedVisibilityScope)`
  ([shared elements with navigation](https://developer.android.com/develop/ui/compose/animation/shared-elements/navigation)).
- **Angle**: not carried. "Only the shared element that is becoming visible will be rendered during the
  transition" ([SharedTransitionScope](https://developer.android.com/reference/kotlin/androidx/compose/animation/SharedTransitionScope)).
  So the Bop page's record is the one drawn in flight. Inferred: both records read one angle held above the
  navigation, as on iOS. No page says a composable that keeps turning can be a shared element; none forbids it.
- **Behind the sleeve**: in flight the shared element "is elevated into a layer overlay" and "will render on
  top of other non-shared UI elements"; after, it "will be dropped from the overlay". To keep the sleeve above
  it: `Modifier.renderInSharedTransitionScopeOverlay(zIndexInOverlay = 1f)` on the sleeve, or
  `zIndexInOverlay` on a shared sleeve
  ([customize shared elements](https://developer.android.com/develop/ui/compose/animation/shared-elements/customize)).
- **Back gesture**: "All versions of Navigation 3 support predictive back." The preview animation is on by
  default from Android 15, behind a developer option on Android 14, and absent below, where back is a plain
  back (same navigation page). Whether the shared record follows the finger on stable Navigation 3 is open:
  the 1.3.0 alphas list "Shared elements don't seek during the deferred (gesture) phase" as a known issue of
  their new machinery, fixed in 1.3.0-alpha05 together with Compose Animation 1.14
  ([Navigation 3 releases](https://developer.android.com/jetpack/androidx/releases/navigation3)).
- **Interruption**: if the target goes away, "the shared element transition for the shared elements with the
  same key will be cancelled"
  ([SharedContentConfig](https://developer.android.com/reference/kotlin/androidx/compose/animation/SharedTransitionScope.SharedContentConfig)).
  A new target mid-flight restarts the animations towards it; that is from a comment in the source
  ([Transition.kt](https://github.com/androidx/androidx/blob/androidx-main/compose/animation/animation-core/src/commonMain/kotlin/androidx/compose/animation/core/Transition.kt)),
  not from a guide. The refusal arrives before the navigation, so it only reverses the wait.
- **Limits, documented**: no shared elements between Views and Compose, including `Dialog` and
  `ModalBottomSheet`; a match needs both elements in the same `SharedTransitionScope`.

**2. One record above the navigation, moved by measured bounds: not needed.**

- `Modifier.animateBounds` and `LookaheadScope` animate a layout change, also for `movableContentOf` content
  ([animateBounds](https://developer.android.com/reference/kotlin/androidx/compose/animation/animateBounds.modifier)).
  No page covers a composable floating above a navigation host. Inferred: predictive back would not move it.

**3. One destination whose content switches by state: no.**

- It is the documentation's basic shared element example (`SharedTransitionLayout { AnimatedContent }`). But
  back is then ours: with a back handler on, "the predictive back animations don't run and you must handle the
  back event"
  ([predictive back gesture](https://developer.android.com/guide/navigation/custom-back/predictive-back-gesture)).

**The wait** on the first screen is a plain Compose animation of the record's place. A refusal gives it a new
target: "If there's already an animation in flight, the animation starts from its current value (and velocity)
and animates toward the target value"
([value-based animations](https://developer.android.com/develop/ui/compose/animation/value-based)).

### Remove animations

- What the setting does: Settings > Accessibility > "Remove animations" writes 0 to the window, transition and
  animator scales
  ([AOSP Settings](https://android.googlesource.com/platform/packages/apps/Settings/+/refs/heads/main/src/com/android/settings/accessibility/DisableAnimationsPreferenceController.java)).
- What Compose does on its own: it reads the animator scale and gives every composition a `MotionDurationScale`
  ([WindowRecomposer.android.kt](https://github.com/androidx/androidx/blob/androidx-main/compose/ui/ui/src/androidMain/kotlin/androidx/compose/ui/platform/WindowRecomposer.android.kt));
  "When the duration `scaleFactor` is 0, the motion will end in the next frame callback"
  ([MotionDurationScale](https://developer.android.com/reference/kotlin/androidx/compose/ui/MotionDurationScale)).
  Inferred from the source: the flight jumps to its end, and a `rememberInfiniteTransition` stops.
- What it does not do: a turning loop written with `withFrameNanos` is not scaled. The app checks
  `ValueAnimator.areAnimatorsEnabled()`
  ([ValueAnimator](https://developer.android.com/reference/android/animation/ValueAnimator)) or the
  `MotionDurationScale` itself. Core Compose has no "reduce motion" value of its own.
- Not found: Android guidance for phone apps that says what to do with motion beyond the setting.

### Works only here

- The toolkit draws one element between two screens, with the system's back preview, on Android 15 and up.

### Confirm on a device or emulator (there is no Android boppin app yet to try it in)

- The record behind the sleeve as it enters and leaves the overlay: a visible change of order.
- The shared record during a predictive back, a cancelled one, and back on Android 8 to 13.
- The whole sequence with animations removed, and with Battery Saver.
- Which navigation library; the findings hold for both, the back behaviour differs by version.

## boppin.de (two documents on one origin)

Today: the landing page's script posts the paste with `fetch`, keeps the Paste box busy, and on an answer calls
`location.assign` to the Bop page's address (`src/paste-box.ts`). Without the script the form posts and the
Worker answers with a redirect. The Bop page slides its own `.disc` out from behind `.cover` with the `slide`
animation. The record's turning is one Web Animation on `.platter`, a child of `.disc` (`src/scripts.ts`).

### The ways

**1. A cross-document view transition for the flight: build this.**

- Opt in with `@view-transition { navigation: auto }` on **both** pages, and give `.disc` the same
  `view-transition-name` on both. "The transition will be enabled if the navigation is same-origin, without
  cross-origin redirects", for a push, replace or traverse not started from the browser's own UI; back and
  forward count even from the browser's UI
  ([CSS View Transitions Level 2](https://drafts.csswg.org/css-view-transitions-2/), §8.3.2). Inferred from
  the same text: `location.assign` from the script and the plain form post with its same-origin redirect both
  qualify, so the flight needs no script.
- **Browsers** (version numbers from MDN's browser-compat-data 8.1.12 and the vendors' notes):

  | Browser | Cross-document view transitions since |
  |---|---|
  | Chrome and Edge, desktop and Android | 126 (June 2024) |
  | Safari on macOS and iOS, so every iOS browser | 18.2 (December 2024) |
  | Firefox | 162, released 2026-12-08 ([release notes](https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/162)) |
  | Samsung Internet | 28 per MDN's data; [caniuse](https://caniuse.com/cross-document-view-transitions) says unsupported |

  caniuse gives 88% of use with full support. It still lists Firefox as partial, against Firefox's own notes.
- **Fallback**: "In browsers that do not support them, the `@view-transition` rule is ignored"
  ([Chrome, Modern Web Guidance](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/consistent-cross-document-transitions.md.txt))
  and the navigation is a plain one. Chrome also skips the transition when the navigation takes "more than
  four seconds" ([Chrome, cross-document view transitions](https://developer.chrome.com/docs/web-platform/view-transitions/cross-document)).
  Inferred: the paste's own wait is over before the navigation starts, so only the Bop page's load counts.
  The Bop page keeps today's `slide` for those cases, and skips it when it arrived by a transition: its
  `pagereveal` event then has a `viewTransition` (that test is from a spec editor's comment, not the spec:
  [Khushal Sagar, CSSWG](https://lists.w3.org/Archives/Public/public-css-archive/2024Jul/0227.html)).
- **Angle**: not carried. The transition uses "a static visual capture of the old state, and a live capture
  of the new state" (§1.2). The landing page's record freezes; the Bop page's record turns from its own start.
  By default the two cross-fade while the group moves and resizes, 0.25 s unless styled.
  Two ways to hide the jump, both inferred, neither documented for this:
  - Pass the angle. `pageswap` fires "right before the old snapshots get taken", and Chrome's guide passes
    data "from one document to another by writing and reading data from sessionStorage" in `pageswap` and
    `pagereveal`. The landing page would write the animation's `currentTime`; the Bop page would set it before
    its first frame. The `pagereveal` listener must sit "in a classic parser-blocking script in the `<head>`"
    (same Chrome guide); today the pages' scripts are inline at the end.
  - Or accept the cross-fade: the old still label fades into the new turning cover over a quarter second.
- A transform on the named element itself is not in the picture: "the transform is ignored" and applied to the
  moving group instead (§12.9.1). The turning is on `.platter`, a child, so it is in the picture, frozen.
- **Behind the sleeve**: the transition layer "paints after all other content". Inside it, "names which only
  exist in the new DOM ... will be painted on top" of paired names (§12.4.2, a note). So a `view-transition-name`
  on the sleeve, which the landing page doesn't have, puts it above the flying record. Unnamed, the sleeve is
  part of the page's picture below the record, and the record pops behind it at the end.
- **The picture's limits**: a browser "may clip the rendered contents if the ink overflow rectangle exceeds
  some implementation-defined maximum" (§12.9.1). A record at the front and centre is inside the viewport.
- **Back**: a traversal runs the transition too, also from the back/forward cache. The spec lets a browser
  ignore it for "a gesture-based transition for a back navigation" (§12.5.1.1). Safari 18.4 "Fixed View
  Transitions to stop running when the user navigates with a swipe"
  ([Safari 18.4 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes)).
  With the Back button the record would fly back out of the sleeve; whether that is wanted is for the
  prototype, and `pageswap` or `pagereveal` can skip it by navigation type.
- Not usable here: `view-transition-name: match-element` is for same-document transitions only; nested groups
  for clipping are Chrome 140 and Samsung Internet 30 only
  ([Chrome, nested groups](https://developer.chrome.com/docs/css-ui/view-transitions/nested-view-transition-groups)).

**2. The wait, on the landing page before the navigation: a CSS transition, no view transition.**

- `.deck` already has `transition: transform .6s`. A class set by `setBusy` moves it to the front and centre;
  taking the class off on a refusal reverses it from where it is, as CSS transitions do
  ([CSS Transitions, reversing](https://drafts.csswg.org/css-transitions/#reversing)).
- A same-document view transition is the wrong tool here: "Only one view transition is allowed to run at a
  time" ([Chrome, same-document view transitions](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)),
  and one still running when the page unloads is skipped (§12.5.1.2).
- An answer that comes at once is no problem: the old picture is whatever is drawn at `pageswap`, so the
  flight starts from wherever the record has got to.
- The label can't become the cover on the landing page unless the paste's answer carries the cover's address;
  today it carries `to` alone. Otherwise the label changes in the flight's cross-fade, once the Bop page's
  cover image has loaded.

**3. One document: fetch the Bop page and swap it in: no.**

- It keeps the one live record and its angle. But the navigation is then ours: with the Navigation API's
  `intercept()`, focus and scroll are reset by its rules
  ([MDN, intercept](https://developer.mozilla.org/en-US/docs/Web/API/NavigateEvent/intercept)), and inferred:
  the Bop page's inline script, its live socket, Back and the back/forward cache all need code of their own,
  against `src/scripts.ts`'s rule that every page works without these scripts.

### Reduced motion

- No browser is documented to skip a view transition by itself under `prefers-reduced-motion`, and the spec
  says nothing. Chrome's guidance has the author switch it off, and marks that "MANDATORY" (the Modern Web
  Guidance page above). The rule "can be nested inside a conditional group rule such as `@media`" (§8.3.1),
  so the opt-in can sit inside `@media (prefers-reduced-motion: no-preference)`.
- `src/styles.ts`'s last rule (`*,*::before,*::after{animation:none!important}`) doesn't reach the
  `::view-transition-*` pseudo-elements (inferred from how selectors match), so this needs its own line.

### Works only here

- The flight can work without any script, and where it is missing nothing breaks.
- The old side is a still picture, so only boppin.de has the frozen-record question.

### Confirm in a browser (Chrome, Safari on an iPhone, Firefox 162)

- The carried angle: how far off it is after the gap between `pageswap` and the first frame.
- The record's label when the cover hasn't loaded at the first frame.
- The sleeve painted above the record through the flight, in all three engines.
- Back, by button and by swipe, in Safari on iOS and Chrome on Android. Chrome's page on swipes is from 2024.
- Samsung Internet, where the two support tables disagree.
- The partly off-screen, `position: fixed` record when a paste is answered before it reaches the centre.

## What I would build

| Platform | The wait | The flight | Angle | Behind the sleeve | Reduce Motion |
|---|---|---|---|---|---|
| iOS | Animation inside the Paste screen | One record in an overlay above the `NavigationStack`, handed to the Bop page's record | One `Turntable` passed to every record | Mask by the sleeve's frame, or hand over before the edge | Ours: no flight, no turning |
| Android | Animation inside the first screen | `sharedElement` across two destinations | One angle held above the navigation | Sleeve in the overlay with a higher `zIndexInOverlay` | Compose ends it; the turning loop is ours |
| boppin.de | CSS transition on `.deck` | Cross-document view transition; today's `slide` where missing | `sessionStorage` from `pageswap`, or the cross-fade | A transition name on the sleeve | Ours: opt in only under `no-preference` |

The three differ in means, as the map's note allows where a platform can't do the shared pick. They can look
alike: the record leaves the centre, moves and shrinks to the sleeve, and ends half out behind it.

## Not verified

- Nothing was run. Every "confirm" list above is open.
- Apple's pages were read through their data files (`developer.apple.com/tutorials/data/...`), the pages
  themselves being scripts. Safari's 18.4 notes the same way.
- Android and web sources were gathered by two helper agents; I read again the release page for Compose
  Animation, the shared element customisation page, the value-based animations page, `MotionDurationScale`,
  Firefox 162's notes, Chrome's cross-document page and its Modern Web Guidance page, Safari 18.4's notes, and
  in the view transitions spec §1.2, §8.3.1, §8.3.2, §12.4.2, §12.5.1.1 and §12.9.1. The rest of their links
  I did not open myself: the spec's §12.5.1.2 and its line on where the transition layer paints, the
  `SharedTransitionScope` and `SharedContentConfig` references, the navigation page for shared elements, the
  Navigation 3 and Navigation release notes, the AOSP and AndroidX sources, the predictive back page,
  `animateBounds`, `ValueAnimator`, MDN's `intercept()` page, Chrome's same-document and nested-groups pages,
  MDN's compat data and caniuse.
- Not from primary sources, and marked where used: three Apple developer forum threads (one answered by Apple
  staff on the point used), two CSS working group mail comments by a spec editor.
