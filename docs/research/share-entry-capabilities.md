# What a share entry may do after making the short link

Research for [#4](https://github.com/IIxauII/boppin/issues/4), part of the map in [#2](https://github.com/IIxauII/boppin/issues/2). Written 2026-11-30.

**Question.** Once boppin's share entry (the iOS extension or Android activity a person picks in a music app's share sheet) holds a bop's short link, how can it get that link into the chat the person wanted to share to, and what does each way cost?

**Platform versions checked.** iOS 27 (27.2.1 is current, [Apple releases](https://developer.apple.com/news/releases/)) and Android 17, API level 37 ([Android 17 announcement](https://android-developers.googleblog.com/2026/06/Android-17.html)).

**How this was checked.** Everything below is read from the linked documentation, platform source, forum posts and app source code. Nothing was run on a device. The items a device has to confirm are collected under [To confirm on a device](#to-confirm-on-a-device).

**How taps are counted.** From the moment the system share sheet is on screen until the message is sent. The taps a music app needs before its system sheet shows (some have a share menu of their own in front of it) belong to [#3](https://github.com/IIxauII/boppin/issues/3). The baseline, sharing the music app's own link with no boppin, is 2 taps (a suggested conversation, then Send) or 3 (the chat app, a recipient, Send).

## Answer in short

- Both platforms let the share entry **show the system share sheet a second time**, now holding the short link. That is the shortest flow on both: **baseline + 1 tap** (the tap on boppin), plus the wait for `/api/paste`.
- Both let it **write the clipboard** without a prompt. That is the fallback for chats that are not share targets, and it costs a trip to the chat app and a paste.
- Neither lets it **hand the link back to the music app** so that the first share sheet carries on with the new link.
- iOS does **not** let a share extension **open its containing app**. The known workaround ships in App Store apps, and Apple's engineers tell developers not to use it.
- Android has no extension limits: the share entry is an ordinary activity. The one trap is a truly windowless activity, which may not wait for the network.

| | iOS share extension | Android `ACTION_SEND` target |
|---|---|---|
| System share sheet again with the short link | Works, documented for extensions; the design guidelines advise against a second modal | Documented, the normal API |
| Leave itself out of that second sheet | No API; a workaround with the activation rule | `EXTRA_EXCLUDE_COMPONENTS`, documented for this use |
| Clipboard write | Allowed, no prompt | Allowed without focus; system confirmation on Android 13+ |
| Open boppin's own app | Unsupported; hack tolerated by App Review so far | Allowed (`startActivity` from a visible activity) |
| Hand the link back to the music app | No | No |
| Suggested conversations under boppin's own entry | No | No (Direct Share is for an app's own conversations) |
| Limits | Low memory cap, quick launch, no background work | An ordinary app process |

## iOS

### Share or Action extension

Both types appear in the share sheet and get the shared items the same way. They differ in purpose, place and looks.

| | Share extension (`com.apple.share-services`) | Action extension (`com.apple.ui-services`, or `com.apple.services` with no UI) |
|---|---|---|
| Apple's stated purpose | "share content with other entities, such as social sharing websites or upload services" ([Share](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Share.html)) | "view or transform content originating in a host app" ([Action](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Action.html)) |
| Place in the sheet | The row of app icons | The list of actions |
| Icon | The containing app's icon, automatically | A template (single-colour) image you supply |
| Name shown | The extension's `CFBundleDisplayName`, else the app's name | The same key; Apple asks for "a single verb or a brief verb phrase" and to "avoid including your company or product name in an action title" |

Sources: [Creating an App Extension](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/ExtensionCreation.html) for name and icon, [App Extension Keys](https://developer.apple.com/library/archive/documentation/General/Reference/InfoPlistKeyReference/Articles/AppExtensionKeys.html) for the identifiers, [HIG: Activity views](https://developer.apple.com/design/human-interface-guidelines/activity-views) for the title wording.

By Apple's wording an Action extension is the closer fit: boppin transforms a link. In the sheet a Share extension looks like the better place since iOS 26: the half-height sheet shows the actions as a row of four buttons, the fourth being "More" by default, and every other action sits behind a swipe up or that button ([MacStories iOS 26 review](https://www.macstories.net/stories/ios-and-ipados-26-the-macstories-review/3), a secondary source). An Action extension that is not among the person's first three favourites would cost one more tap or swipe. How the app row behaves in that half-height sheet is on the device list below.

The programming guide warns that the Share extension point "is not the right choice" for an extension that lets people "perform a different task with their content". No rejection on that ground was found, and every comparable app looked at ships a Share extension (see [Comparable apps](#comparable-apps)). One app may contain both types.

### How the entry is named, ordered and shown

- **Name and icon**: see the table above. The Share extension takes the app's icon; "If you provide a separate icon in your Share extension target, Xcode ignores it."
- **When it is offered**: only for content its `NSExtensionActivationRule` accepts. For a link that is `NSExtensionActivationSupportsWebURLWithMaxCount` = 1 (text may be needed too, depending on what each music app hands over: #3). The rule must not be `TRUEPREDICATE`: "If any app extensions in your containing app include the string `TRUEPREDICATE`, the app will be rejected" ([Handling Common Scenarios](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/ExtensionScenarios.html)).
- **Order**: the app row shows the person's Favorites first, then the system's suggestions. A person moves boppin forward by swiping the row to its end, tapping More, then Edit, then adding it to Favorites ([iPhone User Guide: Customize sharing options](https://support.apple.com/guide/iphone/iphc572ca489/ios); the ordering is described in [MacRumors' how-to](https://www.macrumors.com/how-to/customize-apps-ios-share-sheet), 2020). No API lets an app set its own position.
- **Whether a newly installed extension shows without that step**: no current Apple statement was found. The same Edit screen has a switch per suggested app, so extensions can be on or off; where a new one lands in the row is the system's choice. See [To confirm on a device](#to-confirm-on-a-device).
- The row of suggested people at the top of the sheet belongs to messaging apps. boppin cannot put entries there.

### Limits on memory, time and network

- **Memory**: "Memory limits for running app extensions are significantly lower than the memory limits imposed on a foreground app" ([Creating an App Extension](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/ExtensionCreation.html)). Apple documents no number. Crash logs developers post show 120 MB for share and action extensions ([forum thread 115259](https://developer.apple.com/forums/thread/115259)). One POST and a small view is far below that.
- **Launch**: "aiming for well under one second. An extension that launches too slowly is terminated by the system" (same page). The network call has to start after the view is up, not before.
- **Time**: no documented limit while the extension's view is on screen. An extension cannot "perform long-running background tasks", and after `completeRequest` "the system can terminate your extension at any time" ([Overview](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/ExtensionOverview.html), [Handling Common Scenarios](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/ExtensionScenarios.html)). So the POST has to finish before the extension completes its request; a look that takes seconds needs a visible wait.
- **Network**: `URLSession` works in an extension; the guide describes uploads from one. No entitlement is needed for a Share or Action extension (the "open access" switch is a keyboard-extension rule).
- **Not available**: `UIApplication.shared` and every API marked unavailable for extensions ([Overview](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/ExtensionOverview.html)).
- **Sharing data with the app** (for example a list of bops made): an App Group container, the documented way.

### What the extension may do with the short link

**Show the system share sheet again: allowed, with a design caveat.**
The programming guide itself says "An app extension can send data using AirDrop in the same way an app does: by employing the `UIActivityViewController` class" ([Overview](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/ExtensionOverview.html)). The design guidelines push the other way: "Avoid placing a modal view above your extension. ... While it might be necessary to display an alert above an extension, avoid displaying additional modal views" ([HIG](https://developer.apple.com/design/human-interface-guidelines/activity-views)). That is guidance, not a review rule, and no rejection for it was found. SongLinkr 3.0.0, on the App Store (its commits are from September 2026), puts SwiftUI's `ShareLink` inside its Share extension ([source](https://github.com/harrydayexe/SongLinkr/blob/main/Project/SongLinkrShareExtension/ShareExtensionView.swift)); an older open-source client presents `UIActivityViewController` from its Share extension and completes the request in the sheet's completion handler ([source](https://github.com/Ty3uK/songlink-ios/blob/master/share/ShareViewController.swift)).

There is no API to leave boppin's own extension out of that second sheet. The known workaround: add an item with a made-up type identifier to what is shared, and make the extension's activation rule a predicate that refuses anything carrying that type ([Nutrient, 2016](https://nutrient.io/blog/hiding-action-share-extensions-in-your-own-apps)). `excludedActivityTypes` does not do it: "Apps can only exclude the built-in system activity types ... and are not allowed to exclude extension activities that come from other apps" (Apple Frameworks Engineer, August 2021, [forum thread 115735](https://developer.apple.com/forums/thread/115735)); whether an app's own extension counts as "from other apps" there is untested.

**Write the clipboard: allowed.**
`UIPasteboard.general` is "the systemwide general pasteboard, which you use for general copy-paste operations"; the notices and prompts Apple documents are for reading another app's content, not for writing ([UIPasteboard](https://developer.apple.com/documentation/uikit/uipasteboard)). Share extensions that copy exist in the store (TuneLink, below). Reports of silent failure concern extension code with no view of its own, such as a Safari web extension's native handler ([forum thread 684866](https://developer.apple.com/forums/thread/684866)), which is a reason to copy from an extension that shows a view.

**Open the containing app: not supported.**
- `NSExtensionContext.open(_:completionHandler:)`: "In iOS, the Today and iMessage app extension points support this method" ([reference](https://developer.apple.com/documentation/foundation/nsextensioncontext/open(_:completionhandler:))). From a Share or Action extension developers report it returns `false` ([forum thread 776488](https://developer.apple.com/forums/thread/776488)).
- Apple Frameworks Engineer, January 2025: "There's no supported way for you to launch your app directly from App Extensions, except Today and Widgets" ([forum thread 773342](https://developer.apple.com/forums/thread/773342)).
- The workaround walks the responder chain up to the host's `UIApplication` and calls `open` on it. Apple DTS, September 2024: "App extensions are not allowed to open URLs directly. This isn't accidental, but a deliberate design choice on Apple's part. Don't try to bypass such restrictions ... That just opens yourself up to compatibility problems" ([forum thread 764570](https://developer.apple.com/forums/thread/764570)). iOS 18 broke the variant that used the deprecated `openURL:` selector (same thread).
- **Tolerated**: apps using the workaround are in the store. SongLinkr 3.0.0 uses it for its "open" buttons ([source](https://github.com/harrydayexe/SongLinkr/blob/main/Project/SongLinkrShareExtension/ShareViewController.swift)), and a forum regular notes "apps that do this do seem to get approved by app review" ([forum thread 776488](https://developer.apple.com/forums/thread/776488)).
- **Rejected**: reaching the same goal through private API. One developer reports a May 2026 rejection under guideline 2.5.1 after the static analyser found `LSApplicationWorkspace` in an extension that launched its app ([forum thread 719905](https://developer.apple.com/forums/thread/719905), self-reported, a different extension type).
- Apple's suggested substitute is a local notification the person taps.

**Hand the link back to the music app: no.**
An extension can return items with `completeRequest(returningItems:)`, and the host sees them as `returnedItems` in its share sheet's completion handler: "Use the items in this array to get any changes made to the original data by an extension" ([reference](https://developer.apple.com/documentation/uikit/uiactivityviewcontroller/completionwithitemshandler-swift.typealias)). That only does something in a host written to use them. A music app's share sheet is closed by then in any case: "An activity view dismisses immediately after people complete the task in your share or action extension" ([HIG](https://developer.apple.com/design/human-interface-guidelines/activity-views)).

### What App Review has rejected, and what the rules say

- `TRUEPREDICATE` left in an activation rule: rejected, documented (above).
- A containing app that is only a shell: "To pass app review, your containing app must provide functionality to users; it can't just contain app extensions" ([Creating an App Extension](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/ExtensionCreation.html)); guideline 4.4 adds that apps with extensions "should include some functionality, such as help screens and settings interfaces where possible" ([App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)).
- Private API in an extension: rejected under 2.5.1 (the report above).
- Guideline 4.4 also requires that extensions are disclosed "in the app's marketing text" and "may not include marketing, advertising, or in-app purchases".
- No rule or reported rejection was found against a second share sheet or a clipboard write from a Share extension.

### Viable flows on iOS

| Flow | Steps after the system sheet is open | Taps | Standing |
|---|---|---|---|
| **1. Share again** | boppin → (wait, sheet with the short link opens by itself) → conversation or chat app → Send | 3, or 4 through an app and a recipient | Allowed; against one line of design guidance |
| **2. Copy and close** | boppin → (wait, copied, closes by itself) → leave the music app, open the chat → tap the field, Paste → Send | 1, then about 5 more outside the sheet | Allowed |
| **3. Open boppin's app** | boppin → (app opens on the share page) → Share → conversation → Send | 4, and the person ends up outside the music app | Unsupported; ruled out |

Flow 1 contains flow 2: the second sheet has the system's own Copy action. Not looked at: a Shortcut in the share sheet, which a person sets up themselves.

## Android

The share entry is an activity with an `ACTION_SEND` intent filter for `text/plain` ([Receive simple data](https://developer.android.com/training/sharing/receive)). It runs in boppin's normal app process, with the network through the `INTERNET` permission. The sharing docs describe no memory or time limit particular to a share target (inferred from their silence: the usual rules of an activity apply, such as not blocking the main thread).

### How the entry is named, ordered and shown

- **Name and icon**: "Your app is represented by its icon and label in the Android Sharesheet ... You can set activity or intent filter labels to provide more context. As of Android 10 (API level 29), the Android Sharesheet only uses icons set in the manifest on your `application` tag" ([Receive simple data](https://developer.android.com/training/sharing/receive)). Redomi shows two entries this way, labelled "Convert song" and "Share universal link" ([manifest](https://github.com/acszo/Redomi/blob/master/app/src/main/AndroidManifest.xml)).
- **Order**: the system ranks the apps. A person can pin an app from the sheet (the pin action is in the Sharesheet's source, [IntentResolver](https://android.googlesource.com/platform/packages/modules/IntentResolver/+/refs/heads/main/java/src/com/android/intentresolver/ChooserTargetActionsDialogFragment.java)); phone makers that ship their own sheet may differ.
- No step is needed to enable it: an installed app with a matching filter is listed.

### What the share target may do with the short link

**Start a new Sharesheet with the short link: the documented way to share.**
`Intent.createChooser()` on a new `ACTION_SEND` intent ([Send simple data](https://developer.android.com/training/sharing/send)). The activity is visible when it calls `startActivity`, which is the first listed exception to the background-start limits in force since Android 10: "The app has a visible window, such as an activity in the foreground" ([Background activity starts](https://developer.android.com/guide/components/activities/background-starts)). The newer rules on that page (Android 14, 15 and 17) concern `PendingIntent` and `IntentSender` launches and an opt-in guard for an app's own task; a plain `startActivity` from the visible activity is untouched.

**Leave itself out of that Sharesheet: documented.**
"You can exclude specific targets by providing `Intent.EXTRA_EXCLUDE_COMPONENTS`. Only do this to remove targets you have control over. A common use case is to hide your app's share targets when your users share from within your app" ([Send simple data](https://developer.android.com/training/sharing/send); API level 24, [Intent](https://developer.android.com/reference/android/content/Intent#EXTRA_EXCLUDE_COMPONENTS)).

**A trampoline activity: allowed, but not windowless.**
An activity with `Theme.NoDisplay` must call `finish()` before `onResume()` returns, or the system throws ([CommonsWare on the Android 6.0 check](https://commonsware.com/blog/2015/11/02/psa-android-6p0-theme.nodisplay-regression.html)). It cannot wait for `/api/paste`. The activity that waits needs a window, which may be transparent (a translucent theme) and show only a small progress mark. Redomi's trampoline has no wait because a song.link address is built on the phone from the shared link with no call ([source](https://github.com/acszo/Redomi/blob/master/app/src/main/java/com/acszo/redomi/UniversalLinkActivity.kt)); a bop's short link comes from the server.

**Write the clipboard: allowed.**
Android 10 limited reading ("Unless your app is the default input method editor (IME) or is the app that currently has focus, your app cannot access clipboard data", [Android 10 privacy changes](https://developer.android.com/about/versions/10/privacy/changes)). Writing has no such limit: the platform's check reads "Writing is allowed without focus" ([ClipboardService source](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/services/core/java/com/android/server/clipboard/ClipboardService.java)). From Android 13 the system shows its own confirmation with a preview, and Google asks apps to show a toast of their own only on Android 12L and lower ([Copy and paste](https://developer.android.com/develop/ui/views/touch-and-input/copy-paste)). The Sharesheet also has a Copy button of its own for shared text ([IntentResolver source](https://android.googlesource.com/platform/packages/modules/IntentResolver/+/refs/heads/main/java/src/com/android/intentresolver/ChooserActionFactory.java)).

**Direct Share targets: not for this.**
Direct Share targets are shortcuts an app publishes into its own activities, meant for "contacts from messaging and social apps". Tapping one "must take them to a UI where they can perform an action directly on the subject of the target. Don't present the user a disambiguation UI" ([Provide Direct Share targets](https://developer.android.com/training/sharing/direct-share-targets)). boppin cannot list another app's conversations under its name. The conversations do appear, one tap away, in the second Sharesheet boppin opens.

**Hand the link back to the music app: no.**
`ACTION_SEND` returns nothing to the sender. The one place Android lets an app hand text back is `ACTION_PROCESS_TEXT` (API level 23): an entry in the text-selection menu that receives the selected text and may return a replacement ([Intent](https://developer.android.com/reference/android/content/Intent#EXTRA_PROCESS_TEXT)). That would let a person select a music link already typed into a chat field and swap it for the short link in place. It is a second way in, not part of the share flow.

**Know which app was picked in the second Sharesheet: possible.**
An `IntentSender` passed to `createChooser` receives the chosen component (`EXTRA_CHOSEN_COMPONENT`, API 22; `EXTRA_CHOOSER_RESULT`, API 35) ([Send simple data](https://developer.android.com/training/sharing/send)). Nothing in the flows below needs it.

### Viable flows on Android

| Flow | Steps after the Sharesheet is open | Taps | Standing |
|---|---|---|---|
| **1. Share again** | boppin → (wait, Sharesheet with the short link opens by itself) → conversation or chat app → Send | 3, or 4 through an app and a recipient | Documented APIs throughout |
| **2. Copy and close** | boppin → (wait, copied, system confirmation, closes) → open the chat → long-press, Paste → Send | 1, then about 5 more outside the sheet | Allowed |
| **3. Replace in the chat field** | In the chat: select the pasted music link → boppin in the selection menu → Send | A different starting point | Allowed; an addition |

As on iOS, flow 1 contains flow 2 through the Sharesheet's Copy button.

## Comparable apps

| App | Platform | What its share entry does | Source |
|---|---|---|---|
| SongLinkr 3.0.0 | iOS, App Store | Share extension with its own screen: looks the song up, lists the music apps, a "Share song.link" button opens the system share sheet from inside the extension, an "open in app" button uses the responder-chain workaround. Two taps before the second sheet. | [code](https://github.com/harrydayexe/SongLinkr/tree/main/Project/SongLinkrShareExtension), [listing](https://apps.apple.com/us/app/songlinkr/id1561986085) |
| songlink-ios (2019) | iOS, open source | Share extension: pick a music app, then Open, Copy or Share. Share presents the system sheet, Copy writes the pasteboard, Open uses the `openURL:` variant iOS 18 broke. | [code](https://github.com/Ty3uK/songlink-ios/blob/master/share/ShareViewController.swift) |
| TuneLink | iOS, App Store | Share extension: "the converted link is copied to your clipboard automatically", then it closes by itself. | [review, March 2026](https://tommcfarlin.com/tunelink-easily-convert-music-links-between-spotify-and-apple-music/) |
| Opener | iOS, App Store | Action extension that opens the link in another app the person picks. | [MacStories](https://www.macstories.net/ios/opener-for-ios-8-opens-web-links-in-apps/) |
| Redomi | Android, open source | Two share entries. "Share universal link" is a trampoline: builds the song.link address, starts a new Sharesheet, finishes; it does not leave itself out. "Convert song" shows a bottom sheet of music apps. | [code](https://github.com/acszo/Redomi/blob/master/app/src/main/java/com/acszo/redomi/UniversalLinkActivity.kt) |
| songlink-android (2021) | Android, open source | Transparent activity with dialogs: pick a music app, then Open, Copy or Share. | [code](https://github.com/Ty3uK/songlink-android/blob/master/app/src/main/java/info/karelov/songlink/activities/ShareActivity.kt) |
| odesli-android | Android, open source | Transparent dialog activity; with its auto-copy setting on, it copies the preferred app's link and finishes with no screen. | [code](https://github.com/prochy-exe/odesli-android/blob/main/odesli/src/main/java/com/prochy/odesliandroid/activity/Share.kt) |
| URLCheck | Android, open source | A dialog with Share (new Sharesheet) and Copy buttons, and settings to close after either. | [code](https://github.com/TrianguloY/UrlChecker/blob/master/app/src/main/java/com/trianguloy/urlchecker/modules/companions/ShareUtility.java) |
| Léon | Android, open source | A share entry into its main screen, and a text-selection entry (`PROCESS_TEXT`). | [manifest](https://github.com/svenjacobs/leon/blob/main/androidApp/src/main/AndroidManifest.xml) |
| SongLinkRedirect | Android, web app | An installed web app registered as a share target, no native code. | [repo](https://github.com/jerome-breton/SongLinkRedirect) |

Two patterns recur: a screen with Share and Copy buttons, and a silent step that copies or forwards by itself. None of the iOS apps found opens the second sheet without a tap first; Redomi does on Android.

## Against the ticket's and the map's premises

- **"Hand the link back to the app it was shared from"** does not exist on either platform for a share.
- **"A trampoline activity with no UI"** exists only for work that finishes at once. Waiting for `/api/paste` needs a window, which can be see-through.
- **"A direct share target"** cannot hold other apps' conversations.
- **The map says the apps exist for "one thing the browser can't do: sitting in a music app's share sheet".** On Android an installed web app can: "installed web apps can register with the underlying operating system as a share target", in Chrome 76 and later ([Web Share Target](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target)). It holds for iOS, where Safari has no such API.

## To confirm on a device

1. iOS: the share sheet opened from inside the extension shows the suggested-people row and the chat apps as the first sheet does, and closing it lets the extension complete cleanly.
2. iOS: whether boppin appears in its own second sheet, and whether the activation-rule workaround hides it there without hiding it elsewhere.
3. iOS: where a newly installed Share extension lands in the app row, whether it needs enabling under More, whether Favorites are kept per app or for the whole system, and how much of the app row the half-height sheet of iOS 26 and 27 shows.
4. iOS: a clipboard write from the extension reaches the chat app on iOS 26 and 27.
5. Android: the second Sharesheet's Direct Share row and ranking look the same when opened from boppin's activity as from the music app, on a Pixel and on a phone with a maker's own sheet.
6. Both: how long `/api/paste` takes for a song boppin has not seen, since that wait sits in the middle of every flow.

## Questions this opens for later tickets

- **Forward at once, or show the bop first?** The entry can open the second sheet by itself (fewest taps) or show the song found with Share and Copy buttons (one more tap, and a chance to see a wrong match). For the share-flow prototype, [#12](https://github.com/IIxauII/boppin/issues/12).
- **iOS: Share extension, Action extension, or both?** Place in the sheet favours Share; Apple's wording favours Action. For #12.
- **A link that needs no round trip?** song.link clients forward instantly because the shareable address is derived from the pasted link. A boppin address of that kind (longer, resolved on first open) would remove the wait and the failure case from the share entry. For the API prototype, [#18](https://github.com/IIxauII/boppin/issues/18).
- **What goes into the second share**: the short link alone, or the song's title with it, and whether the link preview (title, cover) is supplied by the entry. For #12 and #18.
- **Minimum OS**: `ShareLink` needs iOS 16, `EXTRA_CHOOSER_RESULT` Android 15; the share sheet's layout changed in iOS 26. For [#15](https://github.com/IIxauII/boppin/issues/15).
- **Android: is a web share target enough?** It contradicts the map's reason for a native Android app; whether that changes anything is the owner's call.
