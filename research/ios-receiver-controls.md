# What a control in the iOS boppin app can do: open another app's link unseen, and read what was copied

Research for [What can a control in the iOS boppin app do: open another app's link without showing boppin, and read what was copied?](https://github.com/IIxauII/boppin/issues/361),
a ticket of [Map: a song link someone sent opens in their own music app](https://github.com/IIxauII/boppin/issues/359).
Read on 2026-12-12, against the iOS boppin app's lowest version, iOS 26.0 (`ios/Config/Base.xcconfig`).
Nothing was built or run: no Xcode, no simulator, no phone.

## The answer in short

- **A control can't do the whole job unseen on its own.** Its App Intent can't read what was copied while the boppin
  app is in the background: an Apple engineer calls that "a matter of policy". To read it, the boppin app has to come
  to the front, and a direct read there asks "Allow Paste". The documented ways an intent opens a link (`OpenIntent`,
  `OpenURLIntent`) also bring the boppin app to the front, and `OpenURLIntent` is documented for the app's *own*
  universal links. Apple's documentation doesn't say what it does with another app's link.
- **A Shortcut is the one route that can stay out of sight on paper.** Shortcuts' own Clipboard goes into the
  boppin app's intent as a parameter, the intent runs in the background and returns the link for the Saved music
  app, and Shortcuts' own Open URLs opens it. Back Tap, the Action button and Control Center's Shortcut control can
  each run that shortcut. Two parts are undocumented: whether Shortcuts asks "Allow Paste" for Clipboard, and whether
  Open URLs hands a music app's universal link to that music app or to Safari. The person has to make or add the
  shortcut: an app can't install one.
- **The share sheet needs no clipboard at all.** An action gets the shared link as an item, with no paste question.
  Opening another app from an action isn't a documented call. Open in boppin already reaches `UIApplication.open`
  another way for `boppin://` (#254), and the same call with a music app's link should work (inferred). The action
  shows only what it draws itself.
- **Lowest iOS**: controls and `OpenURLIntent` need iOS 18.0, choosing whether an intent comes to the front
  (`supportedModes`) needs iOS 26.0, and a widget button that runs a person's chosen shortcut or opens another app
  (`RunSystemShortcutIntent`) needs iOS 27.0 and works in widgets only. Back Tap needs iOS 14 and an iPhone 8 or
  later. The Action button needs an iPhone 15 Pro or later. The paste question and the paste button date from
  iOS 16. All of these are within iOS 26.0 except `RunSystemShortcutIntent`.

## How to read the claims

- **Documented**: Apple's developer documentation, a WWDC session or Apple's support guides say it, linked.
- **Apple staff**: an Apple engineer (DTS) said it on Apple's developer forums. First-hand, but not documentation.
- **Reported**: a developer said it on Apple's forums or elsewhere, and Apple's documentation doesn't. A lead only.
- **Inferred**: a conclusion drawn here from the above. It needs a phone to confirm.

## 1. Controls: can the intent open another app's link without the boppin app in front?

A control is a widget of a new kind: a button or toggle that people put in Control Center, on the Lock Screen or on
the Action button, and that runs one of the app's App Intents.

- **Documented.** "A control allows your app to execute an action, launch your app to a specific view, or launch a
  locked camera capture extension from Control Center, the Lock Screen, or by using the Action button." A button
  runs an `AppIntent` or an `OpenIntent`. To open the app, the intent conforms to `OpenIntent`, and "the Target
  Membership of the app intent [is set] to both the app and the widget extension"
  ([Creating controls to perform actions across the system][controls]). `ControlWidgetButton` is iOS 18.0
  ([ControlWidgetButton][cwb]). Its action label can show text such as "Opening…" while the action runs
  ([init(action:label:actionLabel:)][cwb-label]).
- **Documented.** `OpenIntent`: "The system automatically brings your app to the foreground to run this app intent"
  ([OpenIntent][openintent]).
- **Documented.** `OpenURLIntent` (iOS 18.0) is "an app intent that opens one of your universal links and displays
  its contents." It "uses your app's existing universal link support", and "the system automatically brings your
  app to the foreground to run an app intent of this type." An intent's `perform()` can return it, and it can sit on
  a widget's button ([OpenURLIntent][openurlintent]). `URLRepresentableIntent` "requires your app to support
  universal links. You can't use this protocol with a custom URL scheme" ([URLRepresentableIntent][urlrep]).
- **Apple staff.** "Universal Links are the supported mechanism to open your app from an App Intent." The same
  answer quotes the iOS 18.1 beta 3 release notes: "Fixed: Apps that support universal links might not open normally
  and instead open the browser when the user navigates to a URL provided by the OpenURLIntent or
  URLRepresentableIntent APIs." ([forum thread 762586][f762586], DTS engineer, September 2024).
- **Reported.** The question in that thread says that an `OpenURLIntent` with a custom scheme did nothing from a
  control, while one with an `https` address opened Safari ([thread 762586][f762586]). A developer whose intent
  called `UIApplication.shared.open` itself got `RequestDenied`: "Application … is neither visible nor entitled, so
  may not perform un-trusted user actions." No answer from Apple ([thread 751011][f751011]).
- **Documented (iOS 26.0).** `supportedModes` lets an intent say whether it runs in the background, comes to the
  front first (`immediate`), decides while running (`dynamic`), or comes to the front before it ends (`deferred`)
  ([supportedModes][modes], [IntentModes.ForegroundMode][fgmode]). Under `dynamic`, the intent calls
  `continueInForeground(_:alwaysConfirm:)`, which "attempts to transition the app to the foreground after optionally
  requesting permission to do so", and throws `notAllowed` if it can't ([continueInForeground][cif]). In
  [Explore new advances in App Intents (WWDC25)][wwdc25-275]: "By setting alwaysConfirm to false, the system will
  avoid prompting if there was activity in the last few seconds." `openAppWhenRun` is deprecated in favour of
  `supportedModes` ([openAppWhenRun][oawr]).
- **Documented.** "By default, performing an intent will not foreground your app, so providing dialog and a snippet
  are a great way to show the result of your action" ([Get to know App Intents (WWDC25)][wwdc25-244]).
- **Documented.** `UIApplication.open`: "If the specified URL scheme is handled by another app, iOS launches that
  app … (Launching the app brings the other app to the foreground.)" ([open(_:options:completionHandler:)][uiopen]).
  "If no app is available to handle a universal link, iOS routes it to the person's default browser"
  ([canOpenURL(_:)][canopen]). `universalLinksOnly` opens the address only if an installed app takes it
  ([universalLinksOnly][ulonly]).
- **Documented (iOS 27.0, widgets only).** `RunSystemShortcutIntent` lets a *widget's* button "open another
  installed app", or run an App Shortcut, a person's own shortcut or a system action that the person picks when
  configuring the widget. "The run system shortcut intent doesn't provide functionality in other contexts", and the
  app sees only an opaque `SystemShortcut` ([RunSystemShortcutIntent][rssi], [SystemShortcut][sysshortcut]).
  It opens an app, not an address, and it isn't for controls.

**Inferred.** On iOS 26.0, a control that opens a music app's link with nothing of boppin's shown isn't backed by
any documented API:

- Running in the background, the boppin app can't call `UIApplication.open` (reported above).
- Every documented way to open a link from an intent foregrounds the boppin app first.
- What `OpenURLIntent` does with a link that isn't the boppin app's (a Spotify or Apple Music song link): it might
  bring the boppin app forward and then hand the link on, hand it on without the boppin app, or open it in the
  browser. Only a phone can tell.
- The closest documented route is `supportedModes = [.background, .foreground(.dynamic)]`: the intent does its work
  in the background and comes forward only when it must (a refusal, no Saved music app). When it does come forward,
  the boppin app shows, and iOS may ask first.

## 2. What was copied: can an intent, a control or a Shortcut read it without "Allow Paste"?

- **Apple staff.** "There's no way to read the pasteboard while you're in the background. This isn't an omission,
  but rather a matter of policy." ([forum thread 706761][f706761], DTS engineer, May 2022). **Reported**: extensions
  with no view of their own got nothing from the pasteboard either ([thread 679587][f679587]).
- **Documented.** Since iOS 16, "the system confirms intent for all access to pasteboard items written by other apps.
  If your app continues to access values for pasteboard items using the UIPasteboard API, the system will display a
  modal prompt." It doesn't show for the edit menu's Paste, the keyboard shortcut, or a paste control
  ([What's new in privacy (WWDC22)][wwdc22-privacy]). "In iOS 16 and later, programmatic pasting raises a user alert
  that prompts the user for approval before the app gains access to pasteboard contents"; `UIPasteControl` pastes
  "without a user prompt" ([UIPasteControl][pastecontrol]). "The system confirms intent by verifying the button was
  visibly displayed and tapped" ([WWDC22][wwdc22-privacy]). SwiftUI's `PasteButton` is the same thing, iOS 16
  ([PasteButton][pastebutton]).
- **Apple staff.** "This permission prompt is generated whenever your app accesses the pasteboard directly, that is,
  not going through the Paste menu command, the keyboard shortcut, or `UIPasteControl`. You don't need to add an
  `Info.plist` key" ([forum thread 713770][f713770], DTS engineer, September 2022).
- **Documented.** With no prompt, an app may learn *whether* the clipboard holds a URL, but not which:
  `hasURLs`, `hasStrings`, `numberOfItems`, `types` and pattern detection such as `probableWebURL` "without notifying
  the user" ([UIPasteboard][pasteboard], [detectedPatterns(for:)][detpatterns], iOS 15; patterns iOS 14,
  [probableWebURL][probweb]). Reading the detected *values* does notify ([detectedValues(for:)][detvalues]).
- **Not documented: what the question looks like.** Apple's documentation calls it a "modal prompt" and a "user
  alert" and shows no picture or wording. **Reported** (Apple Community threads and press since iOS 16): an alert
  reading "“<app>” would like to paste from “<other app>”" with **Don't Allow Paste** and **Allow Paste**. It is asked
  again on each read, and since iOS 16.1 each app has a **Paste from Other Apps** setting (Ask, Deny, Allow) in
  Settings, shown once the app has asked. No Apple support page for the setting was found.
- **A control's press as consent: not documented.** Nothing in Apple's documentation counts a control's press as
  "user intent" for the pasteboard. **Inferred**: the intent either runs in the background, where it can't read, or
  brings the boppin app forward, where a direct read asks "Allow Paste", unless the person chose Allow in Settings.
- **Documented.** Shortcuts has a Get Clipboard action: "Use the Get Clipboard action to bring content into a
  shortcut" ([About actions in complicated shortcuts][sc-actions]). Shortcuts asks for some data per shortcut with
  Allow Once, Always Allow or Don't Allow ([Adjust basic privacy settings in Shortcuts][sc-privacy]). Whether Get
  Clipboard asks, and whether it reads the clipboard while Shortcuts runs out of sight (from Back Tap or Control
  Center), is **not documented**. A value from Get Clipboard goes into the boppin app's intent as an ordinary
  parameter, so the boppin app reads no pasteboard itself.

**Inferred.** Only a shortcut can carry what was copied into the boppin app with nothing of boppin's shown. A
control of the boppin app's own can't. Whether that shortcut asks anything on the way is the main thing to try on a
phone.

## 3. Back Tap through a Shortcut that runs the boppin app's intent

- **Documented.** Back Tap is set under Settings > Accessibility > Touch > Back Tap. Double Tap or Triple Tap can run
  "a shortcut" from the Shortcuts area ([Run shortcuts by tapping the back of your iPhone][sc-backtap], iOS 26 guide).
  It needs iOS 14 and an iPhone 8 or later ([Use Back Tap on your iPhone][backtap]).
- **Documented.** The same shortcut can run from Control Center's Shortcut control: "tap Shortcut, tap Choose, then
  select which shortcut to run" ([Use Control Center to run shortcuts][sc-cc]). It can also run from the Action
  button: Settings > Action Button > Shortcut, on the iPhone 15 Pro or later
  ([Run shortcuts with the Action button][sc-action]).
- **Documented.** An intent can hand a value back to the shortcut (`ReturnsValue`, iOS 16, [ReturnsValue][returns]).
  Shortcuts' Open URLs "takes any links passed as input and opens them in Safari" and "also supports URL schemes
  provided by other apps you've installed" ([About share actions in Shortcuts][sc-share]). The guide doesn't say
  what it does with a universal link.
- **Documented.** App Shortcuts are the app's own shortcuts, built in code from one app intent with preset parameters
  ([App Shortcuts][appshortcuts]). An app can link to its page in the Shortcuts app (`ShortcutsLink`), but nothing in
  the documentation lets an app add a multi-step shortcut to someone's library.

**Inferred.** The shortcut would be: Get Clipboard → the boppin app's intent (link in, the Saved music app's link
out, running in the background) → Open URLs. Picked under Back Tap, it is two or three taps on the back and nothing
of boppin's on screen, provided Get Clipboard doesn't ask and Open URLs hands the music app's universal link to that
music app. An App Shortcut alone can't do it: it is one intent, with no step that reads the clipboard. Back Tap lists
shortcuts from the person's library, so the person makes this one, or adds one that boppin.de or the boppin app
links to. Whether Back Tap also lists App Shortcuts isn't documented.

## 4. The share sheet: can an action open the Saved music app with nothing of boppin's shown?

Beside the three entries of [Spec: boppin's entries in the iOS share sheet](https://github.com/IIxauII/boppin/issues/274)
(the Share entry, Share boppin link, Open in boppin):

- **Documented.** An extension's own way to open an address, `NSExtensionContext.open`, is supported only by the
  Today and iMessage extension points on iOS. Using it to open other apps from a Today widget "may require additional
  review" ([NSExtensionContext.open][extopen]).
- **In this repo.** Open in boppin reaches `UIApplication.open` up the responder chain, by its selector, because an
  extension can't call it by name (`ios/Open/OpenViewController.swift`, #254). Its view is clear under
  `NSExtensionActionWantsFullScreenPresentation`, so "nothing of boppin's shows on the way"
  (`ios/BoppinKit/Sources/BoppinKit/OpenInBoppinController.swift`). It opens `boppin://paste?text=…`.
- **Documented.** What was shared reaches the action as `NSExtensionItem`s. That is no pasteboard read, so no paste
  question is asked (see section 2: the question covers the pasteboard only).
- **Documented.** A person's own shortcut can sit in the share sheet ("Show in Share Sheet") and take what was shared
  as its input ([Launch a shortcut from another app][sc-sharesheet]). Shared link → the boppin app's intent → Open
  URLs is the share-sheet form of the shortcut in section 3.

**Inferred.** A fourth action could read the shared link, wait for the Worker's answer, and open the Saved music
app's link with the same call Open in boppin uses. It would show only what it draws itself (a clear view, or the
Share card while it waits). That the call takes another app's link as it takes `boppin://` is likely but untested.
It rests on an undocumented route, so App Review is a risk, as it already is for Open in boppin. The person shares
the link instead of copying it: in a chat app, a long-press on the link gives Share. That is a different gesture
from "copy, then press one control".

## 5. Lowest iOS for each

| What | Lowest iOS | Source |
| --- | --- | --- |
| Controls (`ControlWidgetButton`), in Control Center, the Lock Screen, the Action button | 18.0 | [documented][cwb] |
| `OpenIntent`, `OpensIntent`, `ReturnsValue`, `openAppWhenRun` (deprecated) | 16.0 | [documented][openintent] |
| `OpenURLIntent`, `URLRepresentableIntent` | 18.0 (universal-link fix in 18.1) | [documented][openurlintent], [Apple staff][f762586] |
| `supportedModes`, `continueInForeground`, `systemContext.currentMode` | 26.0 | [documented][modes] |
| `RunSystemShortcutIntent` (widgets only, not controls) | 27.0 | [documented][rssi] |
| The paste question for programmatic reads; `UIPasteControl`, `PasteButton` | 16.0 | [documented][pastecontrol] |
| Pattern detection without a question (`detectedPatterns`) | 14.0 (async form 15.0) | [documented][detpatterns] |
| Per-app Paste from Other Apps setting | 16.1 | reported only |
| Back Tap running a shortcut | 14 (iPhone 8 or later) | [documented][backtap] |
| Action button | hardware: iPhone 15 Pro or later | [documented][sc-action] |
| Control Center's Shortcut control | 18 (the guide's versions start there; inferred) | [documented][sc-cc] |
| Action extension, `NSExtensionItem` | 8.0 | [documented][extopen] |

## What to try on a phone before a spec rests on it

1. `OpenURLIntent` returned from a background intent with a Spotify and an Apple Music song link: does the boppin app
   come forward first, does the music app open, or does Safari?
2. A shortcut (Get Clipboard → the boppin app's intent → Open URLs) run from Back Tap and from Control Center: does
   Shortcuts ask "Allow Paste", does anything of Shortcuts show, and does Open URLs open the music app or Safari?
3. A control whose intent comes forward under `dynamic`: does iOS ask before it comes forward, and does
   `UIPasteboard.general.string` then ask "Allow Paste" each time?
4. An action that opens a music app's link through the responder chain, as Open in boppin opens `boppin://`.

[controls]: https://developer.apple.com/documentation/widgetkit/creating-controls-to-perform-actions-across-the-system
[cwb]: https://developer.apple.com/documentation/widgetkit/controlwidgetbutton
[cwb-label]: https://developer.apple.com/documentation/widgetkit/controlwidgetbutton/init(action:label:actionlabel:)
[openintent]: https://developer.apple.com/documentation/appintents/openintent
[openurlintent]: https://developer.apple.com/documentation/appintents/openurlintent
[urlrep]: https://developer.apple.com/documentation/appintents/urlrepresentableintent
[modes]: https://developer.apple.com/documentation/appintents/appintent/supportedmodes
[fgmode]: https://developer.apple.com/documentation/appintents/intentmodes/foregroundmode
[cif]: https://developer.apple.com/documentation/appintents/appintent/continueinforeground(_:alwaysconfirm:)
[oawr]: https://developer.apple.com/documentation/appintents/appintent/openappwhenrun
[returns]: https://developer.apple.com/documentation/appintents/returnsvalue
[rssi]: https://developer.apple.com/documentation/appintents/runsystemshortcutintent
[sysshortcut]: https://developer.apple.com/documentation/appintents/systemshortcut
[appshortcuts]: https://developer.apple.com/documentation/appintents/app-shortcuts
[uiopen]: https://developer.apple.com/documentation/uikit/uiapplication/open(_:options:completionhandler:)
[canopen]: https://developer.apple.com/documentation/uikit/uiapplication/canopenurl(_:)
[ulonly]: https://developer.apple.com/documentation/uikit/uiapplication/openexternalurloptionskey/universallinksonly
[extopen]: https://developer.apple.com/documentation/foundation/nsextensioncontext/open(_:completionhandler:)
[pasteboard]: https://developer.apple.com/documentation/uikit/uipasteboard
[pastecontrol]: https://developer.apple.com/documentation/uikit/uipastecontrol
[pastebutton]: https://developer.apple.com/documentation/swiftui/pastebutton
[detpatterns]: https://developer.apple.com/documentation/uikit/uipasteboard/detectedpatterns(for:)
[detvalues]: https://developer.apple.com/documentation/uikit/uipasteboard/detectedvalues(for:)
[probweb]: https://developer.apple.com/documentation/uikit/uipasteboard/detectionpattern/probableweburl
[wwdc22-privacy]: https://developer.apple.com/videos/play/wwdc2022/10096/
[wwdc25-275]: https://developer.apple.com/videos/play/wwdc2025/275/
[wwdc25-244]: https://developer.apple.com/videos/play/wwdc2025/244/
[f762586]: https://developer.apple.com/forums/thread/762586
[f751011]: https://developer.apple.com/forums/thread/751011
[f706761]: https://developer.apple.com/forums/thread/706761
[f679587]: https://developer.apple.com/forums/thread/679587
[f713770]: https://developer.apple.com/forums/thread/713770
[sc-actions]: https://support.apple.com/guide/shortcuts/apd081d9d61f/ios
[sc-privacy]: https://support.apple.com/guide/shortcuts/adjust-privacy-settings-apd961a4fc65/ios
[sc-backtap]: https://support.apple.com/guide/shortcuts/run-shortcuts-tapping-iphone-apd897693606/ios
[backtap]: https://support.apple.com/111772
[sc-cc]: https://support.apple.com/guide/shortcuts/run-shortcuts-from-control-center-apd06a9201d4/ios
[sc-action]: https://support.apple.com/guide/shortcuts/run-shortcuts-with-the-action-button-apdfea15680b/ios
[sc-share]: https://support.apple.com/guide/shortcuts/share-actions-apdaf74d75a5/ios
[sc-sharesheet]: https://support.apple.com/guide/shortcuts/run-a-shortcut-from-another-app-apd163eb9f95/ios
