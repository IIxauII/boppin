# How an app gets into the share sheet's up-front action row

Research for [#232](https://github.com/IIxauII/boppin/issues/232), part of the map in [#231](https://github.com/IIxauII/boppin/issues/231). Written 2026-12-08. It builds on the research for #4, [share-entry-capabilities.md](https://github.com/IIxauII/boppin/blob/research/share-entry-capabilities/docs/research/share-entry-capabilities.md), and does not repeat its findings on extension limits, opening the boppin app or the Second share sheet.

**Question.** When a person shares a song from Apple Music, the share sheet shows a row of actions up front (Copy, Share Lyrics, Add to New Quick Note, "Find products on Amazon") and a longer action list below it (holding, for example, "Open in Orion"). How does an entry get into that row, and can boppin's get there?

**Platform versions.** iOS 26, the boppin app's minimum, and iOS 27, the current one.

**How this was checked.** Read from Apple's developer documentation, Human Interface Guidelines, iPhone User Guide, App Review Guidelines and WWDC session transcripts first. Where Apple says nothing, a secondary source is named with its author. Amazon's and Orion's apps are closed source, so how their entries are built is inferred from their own published texts and from where the entries sit; each inference is marked **inferred**. Nothing was run on a device; [What a device has to confirm](#what-a-device-has-to-confirm) lists what needs one.

## Answer in short

- **The up-front row is the person's Favorites among the actions.** It is not a place an app can ask for. Apple's share sheet team described the actions list in iOS 13 as one that "puts users' favorite actions at the top for easy access" ([What's New in Sharing, Apple tech talk, 2019](https://developer.apple.com/videos/play/tech-talks/210/)), and the iPhone User Guide's only controls for the order are the person's: add to Favorites, remove, reorder ([Customize sharing options, iOS 26](https://support.apple.com/en-us/guide/iphone/iphc572ca489/26.0/ios/26.0)). In iOS 26 the Favorites are drawn as a row of round buttons under the app row, everything else as a list below; that layout is described only by secondary sources ([MacStories' iOS 26 review](https://www.macstories.net/stories/ios-and-ipados-26-the-macstories-review/3/)).
- **Four kinds of entry can be actions**: the host app's own activities (`UIActivity`, such as Share Lyrics), system actions (Copy, Add to New Quick Note), **Action extensions** of other installed apps (Find products on Amazon, Open in Orion), and shortcuts a person has turned on with "Show in Share Sheet". An App Intent or App Shortcut is **not** a share sheet entry of its own; it gets there only inside a shortcut the person makes.
- **Find products on Amazon and Open in Orion are the same kind of entry** (both **inferred** to be Action extensions). Amazon's sits up front because it is one of the four Favorites in that sheet: the person (or a past setup) added it, or iOS filled a free slot with it. Orion's is not a Favorite, so it sits in the list. No API lets either app put itself up front.
- **What a person sets**: per action, shown or hidden; per action, in Favorites or not; the order of Favorites. On iOS 27 Apple says these settings apply "only to the app you're customizing", so a Favorite set in Apple Music is a Favorite in Apple Music's sheet ([iOS 27 guide](https://support.apple.com/en-us/guide/iphone/iphc572ca489/27.0/ios/27.0)).
- **What an app sets**: in another app's sheet, only whether its extension is offered for the content (a static rule in its `Info.plist`), its name and its symbol. No documented API favourites, orders, shows or hides it, links to the Edit screen, or turns it on and off from the app's settings. In its own sheet an app decides everything about its own activities, and its activities are listed before the system's.
- **boppin can get into the up-front row of Apple Music's sheet only by the person's hand**: ship an Action extension (the map's **Open in boppin** fits), which lands in the action list, and have the person add it to Favorites (More, Edit, +). Cost: a second extension target and its signing, about the size of today's Share entry, plus the open-the-app workaround #4 describes; nothing a person has to do is removed by any route.

## The share sheet's sections

From top to bottom on iOS 26 and 27. Apple documents the sections; the iOS 26 split of the actions into a round-button row and a list is from MacStories.

| Section | What is in it | Who puts it there | Source |
|---|---|---|---|
| Preview header | Title and image of what is shared | The host app, through `LPLinkMetadata` on its activity items | [What's New in Sharing](https://developer.apple.com/videos/play/tech-talks/210/) |
| Conversation suggestions | People and groups, each with an app's icon | Messaging apps whose Share extension donates `INSendMessageIntent` (SiriKit, not App Intents) | [Supporting suggestions in your app's share extension](https://developer.apple.com/documentation/foundation/supporting-suggestions-in-your-app-s-share-extension) |
| App row | AirDrop, Messages, Mail and every app's **Share extension**, under the app's icon and display name | Share extensions; the sheet "updates its suggestions over time based on a person's favorite apps and conversations" | [Share](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Share.html) ("the sharing area of the activity view controller"), [Supporting suggestions](https://developer.apple.com/documentation/foundation/supporting-suggestions-in-your-app-s-share-extension) |
| Up-front action row | The Favorites among the actions; in the half-height sheet the fourth button is "More" | The person (Edit Actions); iOS fills free slots | [Customize sharing options](https://support.apple.com/en-us/guide/iphone/iphc572ca489/26.0/ios/26.0); layout: [MacStories](https://www.macstories.net/stories/ios-and-ipados-26-the-macstories-review/3/) (secondary) |
| Action list | Every other action, reached by "More" or a swipe up; "Edit Actions" at its end | Same kinds of entry as the row | [Action](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Action.html): "In iOS, an Action extension is listed in the action area of the activity view controller" |

MacStories (review of iOS 26, 2025) on the row: "Your favorite actions are displayed in a row of icons under share extensions; when you expand the share sheet vertically, all other actions are displayed in a list", and the "More" button "is placed by default as the fourth 'favorite' in the row … this button gets swapped with the actual fourth favorite when the full share sheet is revealed". The iOS 26 and 27 developer release notes say nothing about the share sheet ([iOS 26](https://developer.apple.com/documentation/ios-ipados-release-notes/ios-ipados-26-release-notes), [iOS 27](https://developer.apple.com/documentation/ios-ipados-release-notes/ios-ipados-27-release-notes)): the redesign changed the drawing, not the API.

## What can be an action

### The host app's own activities (`UIActivity`)

- An app presenting the sheet passes its own services as `applicationActivities` to `UIActivityViewController` ([init(activityItems:applicationActivities:)](https://developer.apple.com/documentation/uikit/uiactivityviewcontroller/init(activityitems:applicationactivities:))). Each is a `UIActivity` subclass that gives a title, an image, and whether it can act on the items ([UIActivity](https://developer.apple.com/documentation/uikit/uiactivity)).
- Its `activityCategory` is `.action` by default ([activityCategory](https://developer.apple.com/documentation/uikit/uiactivity/activitycategory)), "Activities whose primary purpose is to take an action on the selected item" ([.action](https://developer.apple.com/documentation/uikit/uiactivity/category/action)); `.share` is for sending somewhere ([.share](https://developer.apple.com/documentation/uikit/uiactivity/category/share)).
- Order: "By default, the system lists app-specific actions before actions — such as Add to Files or AirPlay — that are available in multiple apps or throughout the system" ([HIG: Activity views](https://developer.apple.com/design/human-interface-guidelines/activity-views)). The host may leave system activities out with `excludedActivityTypes` ([excludedActivityTypes](https://developer.apple.com/documentation/uikit/uiactivityviewcontroller/excludedactivitytypes)), but "you can't reorder system-provided tasks" (HIG, same page).
- These exist only in the sheet the host app itself presents. boppin cannot put one into Apple Music's sheet. SwiftUI's `ShareLink` takes no custom activities: none of its initializers has such a parameter ([ShareLink](https://developer.apple.com/documentation/swiftui/sharelink)); it needs `UIActivityViewController`.

### System actions

Copy, Add to New Quick Note, Print, Save to Files and the like. Apple Notes documents the Quick Note entry ([Use Quick Notes on iPhone](https://support.apple.com/guide/iphone/use-quick-notes-iph5084c0387/ios)). The host app can exclude them; nobody else can move them.

### Action extensions of installed apps

- An app extension with the extension point `com.apple.ui-services` (with UI) or `com.apple.services` (without), "Add custom actions to the share sheet to invoke your app's functionality from any app" ([App and system extensions](https://developer.apple.com/documentation/technologyoverviews/app-extensions), [Action](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Action.html)).
- Offered only for content its `NSExtensionActivationRule` accepts: counts of web URLs, web pages, text, images, files and so on ([NSExtensionActivationRule](https://developer.apple.com/documentation/bundleresources/information-property-list/nsextension/nsextensionattributes/nsextensionactivationrule), [App Extension Keys](https://developer.apple.com/library/archive/documentation/General/Reference/InfoPlistKeyReference/Articles/AppExtensionKeys.html)).
- Icon: a template glyph; "When possible, use SF Symbols or symbol images. To do this, add the `CFBundleSymbolName` key to your action extension's Info.plist" ([What's New in Sharing](https://developer.apple.com/videos/play/tech-talks/210/)).
- Title: "Prefer a single verb or a brief verb phrase … Avoid including your company or product name in an action title" ([HIG: Activity views](https://developer.apple.com/design/human-interface-guidelines/activity-views)). This is design advice; the App Review Guidelines' section on extensions (4.4) asks only that extensions follow the App Extension Programming Guide, offer some function, and be disclosed in the app's marketing text ([App Review Guidelines 4.4](https://developer.apple.com/app-store/review/guidelines/#extensions)). Amazon's and Orion's titles both name the company.
- Correction to #4's file: since iOS 13, "Share Extensions are now displayed using their containing app's display name, not the extension's display name" ([What's New in Sharing](https://developer.apple.com/videos/play/tech-talks/210/)); the archived guide's `CFBundleDisplayName` rule is older.

### Shortcuts with "Show in Share Sheet"

- A person opens a shortcut's Details and turns on Show in Share Sheet; "The shortcut will now be available in other apps", and to run it they "Scroll down to show available shortcuts" ([Launch a shortcut from another app](https://support.apple.com/guide/shortcuts/launch-a-shortcut-from-another-app-apd163eb9f95/ios)). So shortcuts sit in the action list.
- TUAW (Paul Terpstra, June 2025, a secondary source) says that in iOS 26 shortcuts "now stay hidden under the extended list". Whether a shortcut can be added to Favorites like any other action is not stated by Apple; the Edit screen's controls apply to "an option" in general ([guide](https://support.apple.com/en-us/guide/iphone/iphc572ca489/26.0/ios/26.0)). On the device list.
- An app can supply the actions a shortcut runs (App Intents) and could share a finished shortcut by link, but the person installs it and turns the switch on.

### App Intents and App Shortcuts: not a share sheet surface

- The App Intents framework names its surfaces: Siri, Spotlight, the Shortcuts app, Apple Pencil and the Action button, widgets, controls, Live Activities and Focus ([App Intents](https://developer.apple.com/documentation/appintents)). The share sheet is not among them.
- None of the App Intents sessions from WWDC23 to WWDC26 mentions the share sheet in its transcript: [Explore enhancements to App Intents (WWDC23)](https://developer.apple.com/videos/play/wwdc2023/10103/), [What's new in App Intents (WWDC24)](https://developer.apple.com/videos/play/wwdc2024/10134/), [Bring your app's core features to users with App Intents (WWDC24)](https://developer.apple.com/videos/play/wwdc2024/10210/), [Get to know App Intents (WWDC25)](https://developer.apple.com/videos/play/wwdc2025/244/), [Explore new advances in App Intents (WWDC25)](https://developer.apple.com/videos/play/wwdc2025/275/), [Discover new capabilities in the App Intents framework (WWDC26)](https://developer.apple.com/videos/play/wwdc2026/345/), [Explore advanced App Intents features for Siri and Apple Intelligence (WWDC26)](https://developer.apple.com/videos/play/wwdc2026/343/).
- `isDiscoverable` hides an intent from "system features like Siri, Spotlight, and the Shortcuts app" ([isDiscoverable](https://developer.apple.com/documentation/appintents/appintent/isdiscoverable)); it has no effect on the share sheet beyond what a shortcut can use.
- The conversation suggestions use SiriKit's `INSendMessageIntent`, a different framework, and are for messaging apps' own conversations (see #4's file).

## How the up-front row is filled

1. **The person's Favorites, in their order.** Steps on iOS 26: share, "Swipe left over the row of buttons, tap More, then tap Edit", then show or hide an option, add it to Favorites, remove it, or "Change the order of options in Favorites" ([iOS 26 guide](https://support.apple.com/en-us/guide/iphone/iphc572ca489/26.0/ios/26.0)). Only Favorites can be reordered: the guide offers no order control for the rest.
2. **Per host app on iOS 27.** The iOS 27 page adds: "These changes apply only to the app you're customizing. Repeat the steps in each app to set up its Share menu" ([iOS 27 guide](https://support.apple.com/en-us/guide/iphone/iphc572ca489/27.0/ios/27.0)). The iOS 26, 18 and 17 pages lack that sentence; whether iOS 26 keeps Favorites per app or system-wide is on the device list.
3. **Free slots are filled by iOS.** MacStories: "if you don't add four favorite actions to the new share sheet, the system will automatically pull in the first available ones from the list, starting with app-specific actions and moving to system-wide ones." Apple does not document this. The order of that list follows the HIG's default (the host's own actions first).
4. **Nothing else.** No documented API lets an app add itself to Favorites, set its position, read whether it is a Favorite, or open the Edit screen. The only Settings link an app gets opens its own settings page, "your app's custom settings" ([openSettingsURLString](https://developer.apple.com/documentation/uikit/uiapplication/opensettingsurlstring)), which has no share sheet controls.

## Worked examples

### For contrast: Copy, Share Lyrics, Add to New Quick Note

Copy and Add to New Quick Note are system actions. Share Lyrics appears only in Apple Music, so it is Apple Music's own activity (**inferred**: Apple does not document Music's code; the HIG's Photos example, "Copy Photo, Add to Album", is the documented pattern). It comes before the system actions by the HIG's default order, and is up front as a Favorite or a filled slot.

### "Find products on Amazon" (up front)

- **Mechanism: an Action extension in the Amazon Shopping app (inferred).**
  - Amazon's own feature list: "Whether you're scrolling the web or social media, just hit the Share button and select Find products on Amazon" ([About Amazon, "10 cool features to try in the Amazon Shopping app", Ashley Phillips, 2024, updated 2025](https://www.aboutamazon.com/news/retail/amazon-shopping-app)). TechCrunch reported in 2023 that people can "tap on the 'Share' button, then share the image with the Amazon Shopping app", calling it the "Find-on-Amazon" tool ([TechCrunch, Sarah Perez, 2023-09-14](https://techcrunch.com/?p=2600177)).
  - It sits among the actions, not in the app row, under a verb-phrase title rather than the app's name: that is how Apple places and labels an Action extension; a Share extension would sit in the app row under "Amazon". A shortcut is ruled out because Amazon ships the entry, not the person.
  - It accepts web links (Amazon names "the web or social media") and images, so Apple Music's song link activates it. Apple Music hands over a URL (reported in [#3's research](https://github.com/IIxauII/boppin/blob/research/share-sheet-payloads/docs/research/share-sheet-payloads.md)).
- **Why up front: it is one of the four Favorites in that sheet (inferred).** Either it was added to Favorites (by the owner, or carried over from an earlier setup), or iOS filled a free fourth slot with it. Amazon has no API to put it there. Which of the two it is shows on the Edit screen in Apple Music: is it under Favorites?

### "Open in Orion" (in the action list)

- **Mechanism: an Action extension in Orion, Kagi's browser (inferred).** Kagi's release notes for Orion iOS 1.1.1 (2022-07-05): "Open in Orion added to action sheet in apps" ([Orion iOS release notes 1.1.x, Kagi](https://cdn.kagi.com/updates/changelog-mobile-1.1.3.html)); later notes list fixes for "Open in Orion doesn't work" in 1.3.11, 2024-10-24 ([Orion iOS release notes, Kagi](https://kagi.com/orion/updates/orion-iOS-release-notes.html)). It sits in the action list under a verb-phrase title, as Apple places an Action extension. It must open the Orion app, which an Action extension cannot do through any supported API (#4's file); how Orion does it is not public.
- **Why in the list:** it is not a Favorite in that sheet, and the free slots, if any, went to entries earlier in the list. It would move up front the moment the person adds it to Favorites.

Both examples are the same mechanism. Their places differ only by the person's Favorites (or iOS's filling), not by anything Amazon or Kagi built.

## What a person can configure, and what an app can influence

| Setting | Who sets it | Can the app influence it? |
|---|---|---|
| An action shown or hidden in the sheet | The person, More → Edit, per action switch | No. Its activation rule decides only whether it is offered for this content. |
| An action in Favorites (up front) | The person, More → Edit, + / − | No API. The app can only tell the person the steps (an onboarding screen, help text). |
| Order of Favorites | The person, drag | No |
| Order of non-Favorites | iOS: host's own actions first, then the rest | Only the host app, for its own activities in its own sheet |
| Per app or system-wide | iOS 27: per host app (Apple); iOS 26: unknown | No |
| The app row's apps and order | The person (Favorites and per-app switches under the app row's More, see #4's file); iOS suggests by use | No; messaging apps can add conversation suggestions |
| The extension on or off from the app's own settings | Not possible: the activation rule is fixed in the signed `Info.plist` ([NSExtensionActivationRule](https://developer.apple.com/documentation/bundleresources/information-property-list/nsextension/nsextensionattributes/nsextensionactivationrule)); Apple documents no runtime switch | No (inferred from the absence of any API) |
| The app's own activities in its own sheet | The app: which to pass, `canPerform` per share, `excludedActivityTypes` for system ones | Yes, fully, and they may follow the app's settings |
| A link to the Edit screen | none | No public URL; `openSettingsURLString` opens only the app's own settings |

## Routes for boppin

| Route | Where it lands in Apple Music's sheet | Up front? | Cost |
|---|---|---|---|
| **Action extension** (e.g. **Open in boppin**) | Action list, under the boppin symbol and a verb-phrase title | When the person adds it to Favorites (on iOS 27, in each music app separately), or if iOS fills a free slot with it | A second extension target beside the Share entry: its own bundle ID, provisioning and signing in the release workflow, an `Info.plist` with an activation rule for one web URL (plus text, per #3), a `CFBundleSymbolName`, a small view controller using BoppinKit. Opening the boppin app needs the undocumented responder-chain workaround from #4. Roughly the size of the existing Share entry. |
| **Share extension** (today's Share entry) | App row | Never in the action row | Built |
| **App Intent + a shortcut** | Action list, among shortcuts (hidden under the expanded list on iOS 26 per TUAW) | Only if the person favourites it (unconfirmed for shortcuts) | Low for boppin (one App Intent taking a URL); high for the person, who builds or installs the shortcut and turns on Show in Share Sheet; it runs in the Shortcuts app with its progress notification |
| **`UIActivity`** | Not in Apple Music's sheet at all | Only in sheets boppin presents (the boppin app, the Second share sheet), where it comes first by default | Low, but answers a different question |

**Answer: yes, but only the person can put boppin there.** The route is an Action extension, which is also what the map's settled **Open in boppin** action is likely to be. It appears in the action list as soon as the boppin app is installed (the device list checks whether it appears switched on) and moves into the up-front row when the person adds it to Favorites. boppin's part is to ship the extension and to teach the steps (More → Edit → + next to the action), for example on the First-open slides. The HIG advises against a product name in an action title; both worked examples ignore that advice without App Review consequences known to this research.

## What a device has to confirm

1. On iOS 26: is the Favorites setting per host app (as iOS 27's guide says) or system-wide? Add an action to Favorites in Apple Music, then share from Safari.
2. On the owner's phone, in Apple Music: More → Edit. Is "Find products on Amazon" under Favorites? If not, iOS filled the slot, and the fill order should be noted.
3. How many Favorites the half-height sheet shows before "More" on iOS 26 and 27, and how many in the expanded sheet (MacStories: three plus More, four expanded).
4. Whether a newly installed Action extension appears switched on in the list, or must first be switched on under Edit.
5. Whether a shortcut with Show in Share Sheet can be added to Favorites and so appear up front.
6. Whether an Action extension accepting one web URL is offered for an Apple Music song share, and whether it is offered in Spotify's system sheet too.
7. Whether "Open in boppin" as a title passes App Review (no rule found against it; Amazon and Orion ship such titles).
