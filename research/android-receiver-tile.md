# What a Quick Settings tile and the share sheet can do in the Android boppin app

Research for [#362](https://github.com/IIxauII/boppin/issues/362), part of the map in
[#359](https://github.com/IIxauII/boppin/issues/359): someone copies a music app's song link, presses one control, and
the song opens in the Saved music app of the boppin app on that phone, with nothing of boppin's shown on the way.
Checked on 2026-12-12 for the Android boppin app's range, API 26 (Android 8) to API 37 (Android 17). Findings only:
nothing here is a decision, and nothing was built or run on a phone or an emulator.

Each claim carries one label:

- **documented**: developer.android.com says so, or AOSP's source does. Source links point at `frameworks/base` at the
  `android-17.0.0_r2` tag ([`008444ab`][aosp]) unless an older tag is named because the behaviour changed.
- **inferred**: reasoned from documented facts; not stated anywhere.
- **device**: needs a phone to settle; listed in [Device checklist](#device-checklist).

## Answer in short

- **What was copied.** A tile can't read the clipboard on Android 10 and up. The tile's code runs in boppin's process,
  but the window with focus is the system's Quick Settings panel. The read gives `null` (and `hasPrimaryClip()` gives
  `false`), with no exception and no prompt (documented). On Android 8 and 9 any installed app could read it at any
  time, so a tile could read it there (documented). The way that works on every version: the tap opens a see-through
  activity of boppin's, which reads the clipboard once its window has focus (inferred, device). From Android 12 that
  read makes the system show its own toast, "boppin pasted from your clipboard", once per copied link (documented).
- **Opening the music app.** A tile can start any activity, including another app's link, with
  `startActivityAndCollapse`. It takes an `Intent` on API 24–33 and a `PendingIntent` from API 34. The `Intent` form
  throws for an app that targets 34+ running on Android 14+ (documented). The system starts the `PendingIntent` only
  while the tap is still being handled (documented). But the tile doesn't know the Saved music app's link at that
  moment: it can't read the clipboard and has no time to ask the Worker. So the tap has to open boppin's see-through
  activity. That activity reads, asks the Worker, starts the music app's link and finishes (inferred). On a locked
  phone the system asks for the unlock first, unless the activity is marked to show over the lock screen; the
  clipboard can't be read while locked (documented).
- **The share sheet.** A second `ACTION_SEND` `text/plain` activity can sit beside today's Share entry. It is listed in
  the share sheet with its own label and boppin's app icon (documented). The link arrives in `EXTRA_TEXT`, so there is
  no clipboard and no toast (documented). With a see-through theme and no content, it draws nothing while it asks the
  Worker. It may start the music app because its window is in front (documented rule, inferred that a see-through
  window counts; device). `Theme.NoDisplay` doesn't fit: such an activity must call `finish()` before `onResume()`
  ends, or it crashes, so it can't wait for the Worker (documented).
- **Lowest API.** Everything needed exists at API 26 or lower. The version splits are: the tile's two
  `startActivityAndCollapse` forms (below 34 / 34+), the clipboard focus rule (29+), the toast (31+), the clipboard
  clearing itself after an hour (33+), and a crash on Android 8.0 only for a see-through activity that fixes its
  orientation. See [the table](#lowest-api-for-each-piece).

## 1. What was copied: can a tile read the clipboard?

- **documented**: "Unless your app is the default input method editor (IME) or is the app that currently has focus,
  your app cannot access clipboard data on Android 10 or higher." ([Android 10 privacy changes][a10-clip])
- **documented**: the check is `clipboardAccessAllowed`. A read is allowed for the default keyboard, an app holding
  `READ_CLIPBOARD_IN_BACKGROUND` (the shell), a uid that owns the focused window (`isUidFocused`), the content capture
  or augmented autofill service, or a virtual device's owner. Otherwise it logs "Denying clipboard access to …,
  application is not in focus" and returns `false`. `getPrimaryClip` then returns `null`
  ([ClipboardService.java#1640][clip-allowed], [#751][clip-get]). `getPrimaryClipDescription` and `hasPrimaryClip` go
  through the same check ([#824][clip-desc], [#862][clip-has]). So a tile can't even see whether a link was copied.
- **documented**: `isUidFocused(uid)` is true only when a display's current focus window belongs to that uid
  ([WindowManagerService.java#9037][wm-focused]). A `TileService` has no window of its own (the panel and its tiles are
  the system UI's), so its reads fail (inferred from the two facts above; the source has no tile exception).
- **documented**: there is no target-SDK switch: the rule applies to every app on Android 10+. It was added in
  Android 10 ([android-10.0.0_r1 ClipboardService.java#741][clip-10]). On Android 9 and lower, "Installed apps can
  access the clipboard at any time" ([android-9.0.0_r1 ClipboardService.java#622][clip-9]).
- **documented**: a read also returns `null` while the phone is locked (`isDeviceLocked`,
  [ClipboardService.java#1504][clip-locked]).
- **documented**: from Android 12, `getPrimaryClip()` reading another app's clip shows a system toast
  "APP pasted from your clipboard" ([Android 12 changes][a12-clip], [copy and paste guide][copy-paste]). The string
  is `%1$s pasted from your clipboard` ([strings.xml#3296][clip-string]). It is not shown when the clip is the app's
  own, when the app already read this clip, when the app only asks for `getPrimaryClipDescription()`, or when the
  person turned off clipboard access notices in the privacy settings
  (`CLIPBOARD_SHOW_ACCESS_NOTIFICATIONS`, [ClipboardService.java#1833][clip-flags], [#1788][clip-toast]).
- **documented**: from Android 13 the system clears the clipboard after a timeout, by default 3,600,000 ms (one hour),
  counted again on each copy and each read ([ClipboardService.java#151][clip-timeout], [#688][clip-autoclear]; absent
  in [android-12.1.0_r1][clip-12l], present in [android-13.0.0_r1][clip-13]). A link copied over an hour ago may be
  gone.
- **inferred**: so the reading has to happen in an activity of boppin's that has window focus. The tap opens it (see
  section 2), and it reads in `onWindowFocusChanged(true)`, not in `onCreate` or `onResume`: focus arrives after the
  panel closes. **device**: how long after the tap focus arrives, and whether a read in `onResume` already works.
- **What happens when it can't** (all **documented** above): no exception and no system prompt. The read is `null`, the
  same as an empty clipboard. Below Android 12 nothing at all is shown; from 12 a successful read shows the toast and
  a failed one shows nothing. Telling "nothing copied" from "not allowed" is not possible from the return value
  (inferred). What boppin shows then is #364's question.

## 2. Opening the music app from a tile

- **documented**: `startActivityAndCollapse(Intent)` is deprecated in API 34, and "@throws UnsupportedOperationException
  if called in versions UPSIDE_DOWN_CAKE and up". The switch is the compat change `START_ACTIVITY_NEEDS_PENDING_INTENT`,
  enabled for apps targeting 34+ ([TileService.java#248, #419][ts-intent], [TileService reference][ts-ref]). The
  boppin app targets 37, so on Android 14+ only the `PendingIntent` form works.
- **documented**: `startActivityAndCollapse(PendingIntent)` "Starts an Activity. Will collapse Quick Settings after
  launching." ([TileService.java#438][ts-pi]). It and `Tile.setActivityLaunchForClick(PendingIntent)` are new in
  Android 14 (API 34): neither is in [android-13.0.0_r1][ts-13], both are in [android-14.0.0_r1][ts-14].
  `setActivityLaunchForClick` makes the system start the activity itself on a tap, without calling `onClick`
  ([CustomTile.java#413][ct-click]).
- **documented**: the system starts the tile's `PendingIntent` only if it is for an activity and the tap's window token
  is still held. Otherwise it logs "Intent not for activity." or "Launching activity before click" and starts nothing
  ([CustomTile.java#538][ct-start]). The `PendingIntent` may be for any activity, boppin's or another app's (inferred:
  the only check is `isActivity()`).
- **documented**: the system UI sends it with `MODE_BACKGROUND_ACTIVITY_START_ALLOWED`
  ([ActivityStarterInternalImpl.kt#233][sysui-bal]). So the boppin app, as the `PendingIntent`'s creator, needs no
  opt-in of its own under the Android 14/15 background-start rules ([background starts][bal]).
- **documented**: on a locked phone the system dismisses the lock screen first, unless the activity would show over it
  (`startPendingIntentMaybeDismissingKeyguard`, `wouldPendingShowOverLockscreen`,
  [ActivityStarterInternalImpl.kt#186][sysui-lock]). With the clipboard closed while locked (section 1), boppin's
  activity should not be marked to show over the lock screen (inferred).
- **documented**: a tile service is bound with `BIND_ALLOW_BACKGROUND_ACTIVITY_STARTS` only for apps targeting below 34
  ([TileLifecycleManager.java#283][tlm-bind]). The boppin app gets no background-start right from its tile, so after
  `onClick` returns it can't start the music app later from the service.
- **inferred**: the tile can't open the Saved music app's link directly. The link depends on what was copied, which
  the tile can't read (section 1), and on the Worker's answer, which can't arrive before the system needs the
  `PendingIntent`. The tap therefore opens boppin's see-through activity (section 3 says how it draws nothing). That
  activity reads the clipboard, asks the Worker, starts the music app with `ACTION_VIEW` and finishes. This path is
  the same on every version from 26 to 37: the `Intent` form below 34, `setActivityLaunchForClick` or the
  `PendingIntent` form from 34.
- **documented**: the guide asks for `FLAG_ACTIVITY_NEW_TASK` on the tile's intent from API 28
  ([Quick Settings guide][qs-guide]).
- **documented**: the system UI animates a launch from a tile. For a see-through window it uses a transparent
  background colour ([ActivityTransitionAnimator.kt#2271][sysui-anim]). **device**: what the tile's expand animation
  looks like when the window it opens draws nothing.
- **documented**: opening the music app's link needs no `<queries>`: "the `startActivity()` method doesn't require
  package visibility to start another application's activity" ([package visibility use cases][pv-cases]). From
  Android 12 a web link opens in an app only if that app is verified for the host, else in the default browser
  ([Android 12 changes][a12-web]). `FLAG_ACTIVITY_REQUIRE_NON_BROWSER` (API 30) makes the start fail instead of opening
  a browser ([use cases][pv-cases]). The boppin app already opens a music app's link this way (`LinkOut.kt`).
- **documented**: adding the tile takes the person's own steps below Android 13; from 13, `requestAddTileService`
  shows a system prompt, only while the app is in the foreground, and the system may stop asking after repeated
  refusals ([Quick Settings guide][qs-guide], [StatusBarManager][sbm]). The guide advises against tiles "for one-time
  user actions" and to keep two tiles at most per app (same page).

## 3. The share sheet: opening the Saved music app without drawing anything of boppin's

- **documented**: an activity with an `ACTION_SEND` / `text/plain` intent filter is listed in the share sheet; the
  shared text is in `EXTRA_TEXT`. The activity or intent filter may carry its own label. From Android 10 the share
  sheet uses only the `<application>` icon ([receive data guide][receive]). So a second boppin activity beside the
  Share entry shows boppin's icon under its own label (inferred from the same page).
- **documented**: nothing of the clipboard is involved, so no Android 12 toast (section 1).
- **documented**: `Theme.Translucent` is a transparent `windowBackground` with `windowIsTranslucent`
  ([themes.xml#680][themes]); the Share entry's own theme already does this (`Theme.Boppin.ShareEntry`). An activity
  with such a window and no content view draws nothing, and the music app stays visible below (inferred).
  **device**: whether any maker's system draws a dim or an animation for it.
- **documented**: `Theme.NoDisplay` is for "activities that don't actually display a UI; that is, they finish
  themselves before being resumed" ([themes.xml#702][themes-nd], [R.style][rstyle]). For an app targeting above API 22,
  an activity that is not visible and not finished when `onResume()` ends throws "did not call finish() prior to
  onResume() completing" ([Activity.java#9526][act-nd]). It can't wait for the Worker.
- **documented**: an app may start activities while it "has a visible window, such as an activity in the foreground"
  ([background starts][bal]). **inferred**: a see-through activity in front counts, so it can start the music app after
  the Worker answers. **device**: confirm the start isn't blocked when the window draws nothing.
- **inferred**: while the see-through activity waits, touches go to its invisible window, not to the music app below,
  and Back ends it. How long that may last, and what shows if the Worker is slow or refuses, is #364's question.
- **inferred**: when the shared link is already from the Saved music app, there is nothing to ask the Worker. The
  activity could open the link at once, and even a `NoDisplay` activity would do. This depends on the rule (#360).
- **documented**: on Android 8.0 only (API 26), an app targeting above 26 whose see-through activity fixes its screen
  orientation crashes with "Only fullscreen opaque activities can request orientation"
  ([android-8.0.0_r1 Activity.java#980][act-o]; gone in 8.1). Neither see-through activity may set
  `screenOrientation`. The manifest sets none today.

## Lowest API for each piece

| Piece | Lowest API | Notes |
| --- | --- | --- |
| `TileService`, `startActivityAndCollapse(Intent)` | 24 | Throws on 34+ for the boppin app (targets 37) ([TileService][ts-intent]) |
| `startActivityAndCollapse(PendingIntent)`, `Tile.setActivityLaunchForClick` | 34 | [android-14.0.0_r1][ts-14] |
| `StatusBarManager.requestAddTileService` | 33 | [Quick Settings guide][qs-guide] |
| `ClipboardManager.getPrimaryClip` | 11 | Any app reads any time up to API 28; focus needed from 29 ([9][clip-9], [10][clip-10]) |
| "… pasted from your clipboard" toast | 31 | [Android 12 changes][a12-clip] |
| Clipboard cleared after an hour | 33 | [android-13.0.0_r1][clip-13] |
| `ACTION_SEND` share target, `EXTRA_TEXT` | 1 | Icon from `<application>` only from 29 ([receive][receive]) |
| `Theme.Translucent`, `Theme.NoDisplay` | far below 26 | Translucent plus a fixed orientation crashes on 26 only ([8.0][act-o]) |
| `ACTION_VIEW` without `<queries>` | 1 | Visibility filtering from 30 doesn't touch `startActivity` ([use cases][pv-cases]) |
| `FLAG_ACTIVITY_REQUIRE_NON_BROWSER` | 30 | [use cases][pv-cases] |

Android 16 and 17's behaviour change pages list nothing for the clipboard, tiles, see-through activities or share
targets. The background-start changes there apply to an app that sends a `PendingIntent` or `IntentSender`, which
neither path does ([16 all][a16-all], [16 targeting][a16-t], [17 all][a17-all], [17 targeting][a17-t]).

## Device checklist

1. On Android 10+, the tile opens the see-through activity: does a clipboard read in `onResume` work, or only after
   `onWindowFocusChanged(true)`? How long after the tap?
2. On Android 14+, with `setActivityLaunchForClick` and with `startActivityAndCollapse(PendingIntent)`: what does the
   tile's launch animation show when the window draws nothing?
3. A see-through activity that drew nothing starts a music app's link after a two-second wait: started or blocked
   ("Background activity launch blocked!" in logcat)?
4. On a locked phone, the tile: does the unlock prompt come first, and is the clipboard readable afterwards?
5. Android 12+: the toast's wording and position over the music app, and that it appears once per copied link.
6. Android 8.0 (API 26): both see-through activities open without a crash.

## Sources

- AOSP `frameworks/base` at `android-17.0.0_r2`: [`008444ab`][aosp]; older tags where linked above.
- Android docs: [Android 10 privacy changes][a10-clip], [Android 12 changes for all apps][a12-clip],
  [copy and paste][copy-paste], [background activity starts][bal], [Quick Settings tiles][qs-guide],
  [TileService][ts-ref], [receive data from other apps][receive], [package visibility use cases][pv-cases],
  [StatusBarManager][sbm], [R.style][rstyle], and the Android 16 and 17 behaviour change pages linked above.

[aosp]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451
[a10-clip]: https://developer.android.com/about/versions/10/privacy/changes
[a12-clip]: https://developer.android.com/about/versions/12/behavior-changes-all
[a12-web]: https://developer.android.com/about/versions/12/behavior-changes-all
[a16-all]: https://developer.android.com/about/versions/16/behavior-changes-all
[a16-t]: https://developer.android.com/about/versions/16/behavior-changes-16
[a17-all]: https://developer.android.com/about/versions/17/behavior-changes-all
[a17-t]: https://developer.android.com/about/versions/17/behavior-changes-17
[copy-paste]: https://developer.android.com/develop/ui/views/touch-and-input/copy-paste
[bal]: https://developer.android.com/guide/components/activities/background-starts
[qs-guide]: https://developer.android.com/develop/ui/views/quicksettings-tiles
[ts-ref]: https://developer.android.com/reference/android/service/quicksettings/TileService
[receive]: https://developer.android.com/training/sharing/receive
[pv-cases]: https://developer.android.com/training/package-visibility/use-cases
[rstyle]: https://developer.android.com/reference/android/R.style
[sbm]: https://developer.android.com/reference/android/app/StatusBarManager
[clip-allowed]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/services/core/java/com/android/server/clipboard/ClipboardService.java#1640
[clip-get]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/services/core/java/com/android/server/clipboard/ClipboardService.java#751
[clip-desc]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/services/core/java/com/android/server/clipboard/ClipboardService.java#824
[clip-has]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/services/core/java/com/android/server/clipboard/ClipboardService.java#862
[clip-locked]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/services/core/java/com/android/server/clipboard/ClipboardService.java#1504
[clip-toast]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/services/core/java/com/android/server/clipboard/ClipboardService.java#1788
[clip-flags]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/services/core/java/com/android/server/clipboard/ClipboardService.java#1833
[clip-timeout]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/services/core/java/com/android/server/clipboard/ClipboardService.java#151
[clip-autoclear]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/services/core/java/com/android/server/clipboard/ClipboardService.java#688
[clip-string]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/core/res/res/values/strings.xml#3296
[clip-9]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-9.0.0_r1/services/core/java/com/android/server/clipboard/ClipboardService.java#622
[clip-10]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-10.0.0_r1/services/core/java/com/android/server/clipboard/ClipboardService.java#741
[clip-12l]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-12.1.0_r1/services/core/java/com/android/server/clipboard/ClipboardService.java
[clip-13]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-13.0.0_r1/services/core/java/com/android/server/clipboard/ClipboardService.java
[wm-focused]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/services/core/java/com/android/server/wm/WindowManagerService.java#9037
[ts-intent]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/core/java/android/service/quicksettings/TileService.java#410
[ts-pi]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/core/java/android/service/quicksettings/TileService.java#432
[ts-13]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-13.0.0_r1/core/java/android/service/quicksettings/TileService.java
[ts-14]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-14.0.0_r1/core/java/android/service/quicksettings/TileService.java
[ct-click]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/packages/SystemUI/src/com/android/systemui/qs/external/CustomTile.java#413
[ct-start]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/packages/SystemUI/src/com/android/systemui/qs/external/CustomTile.java#538
[tlm-bind]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/packages/SystemUI/src/com/android/systemui/qs/external/TileLifecycleManager.java#283
[sysui-bal]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/packages/SystemUI/src/com/android/systemui/statusbar/phone/ActivityStarterInternalImpl.kt#226
[sysui-lock]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/packages/SystemUI/src/com/android/systemui/statusbar/phone/ActivityStarterInternalImpl.kt#186
[sysui-anim]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/packages/SystemUI/animation/src/com/android/systemui/animation/ActivityTransitionAnimator.kt#2271
[themes]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/core/res/res/values/themes.xml#680
[themes-nd]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/core/res/res/values/themes.xml#702
[act-nd]: https://android.googlesource.com/platform/frameworks/base/+/008444ab4b0b846a884dcbe6de97d8d5cd4e7451/core/java/android/app/Activity.java#9526
[act-o]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-8.0.0_r1/core/java/android/app/Activity.java#980
