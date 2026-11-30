# Native stack baseline for boppin's apps

Research for #8, "Which native UI toolkits, minimum OS versions and project formats fit boppin's apps?".
Feeds #15 (pick the stack) and #17 (repo layout prototype). Every source was read on **2026-11-30**; each
footnote links one.

Scope: two small apps, Swift on iOS and Kotlin on Android, no cross-OS framework. Each has a Paste box with
Suggestions, a view of one Bop (cover, one button per App, copy and share) and an entry in the system share
sheet. Coding agents on Linux write and edit the code, so project files must be plain text and merge cleanly.

How to read it: "measured" means read from the vendor's page or file today; "inferred" means my conclusion
from those. Nothing here was built or run: no Xcode and no Android build was involved (see
[Not verified](#not-verified)).

## Recommendation in short

| | iOS | Android |
|---|---|---|
| **UI toolkit** | SwiftUI everywhere; the share extension is a ~20-line `UIViewController` that hosts a SwiftUI view | Jetpack Compose with Material 3 |
| Runner-up | SwiftUI app, UIKit share extension | Views (in maintenance mode, see below) |
| **Minimum OS** | iOS 18 | Android 8.0 (API 26) |
| Runner-up | iOS 26 | Android 10 (API 29) |
| **Built with** | Xcode 27.2+, Swift 6.4, iOS 27 SDK | AGP 9.5, Gradle 9.9 wrapper, Kotlin 2.4.21, Compose BOM 2026.11.01, compile and target SDK 37 |
| **Project format** | Checked-in `.xcodeproj` in the JSON `project.xcproj` format, buildable folders, settings in `.xcconfig`, shared code in a local Swift package | One Gradle build, one `:app` module, Kotlin DSL, `gradle/libs.versions.toml`, wrapper checked in |
| Runner-up | XcodeGen `project.yml`, generated project not checked in | `:app` plus a pure-Kotlin `:core` module |
| **Shared with the Worker** | One JSON file of the Catalog's data and icon paths, read by the Worker and turned into platform assets by a script; API types written by hand and held together by shared JSON fixtures | same |
| Runner-up | An OpenAPI document generating Swift and Kotlin types | same |

Reasons are in [section 6](#6-recommended-baseline-and-runner-up).

## 1. Current releases

| What | Current | Notes |
|---|---|---|
| iOS | 27.2 (27.3 in beta) | iOS 27 runs on iPhone 11 and later, and iPhone SE 2nd generation and later[^ios-rn][^ios27-devices] |
| Xcode | 27.2 (27.3 beta 2) | Needs macOS Tahoe 26.6+. Ships the iOS 27.2 SDK and Swift 6.4. Can target iOS 15 to 27[^xcode-support][^xcode-rn] |
| Swift | 6.4 in Xcode 27.2; 6.4.3 is the newest open-source release (2026-11-20) | [^xcode-support][^swift-rel] |
| Android | 17 (API 37), released 2026-06-16 | [^a17] |
| Android Studio | Rabbit 2, 2026.2.2 Patch 3 | [^studio] |
| Android Gradle plugin (AGP) | 9.5.0 (October 2026); 9.5.3 is the newest patch on Google's Maven | Needs Gradle 9.6.0+, JDK 17, build tools 36.0.0. Supports up to API 37[^agp] |
| Gradle | 9.9.3 (2026-11-27) | [^gradle-rel] |
| Kotlin | 2.4.21 (2026-10-08); 2.5.0 is at RC2 | [^kotlin-rel] |
| Jetpack Compose | BOM 2026.11.01: Compose UI 1.13.0 (2026-11-18), Material 3 1.5.0 | [^bom][^compose-ui-rn] |

## 2. UI toolkit

### iOS: SwiftUI or UIKit

Apple publishes no sentence that says "use SwiftUI, not UIKit". What it does publish (measured):

- Xcode's documented starting point is "a basic SwiftUI project"[^new-project].
- The iOS planning page calls SwiftUI "an ideal choice for development" for its availability on every
  Apple platform[^planning].
- SwiftUI "is designed to work alongside UIKit", and UIKit "works seamlessly with the SwiftUI framework":
  either can host the other[^swiftui][^uikit].

**The share extension is the one place UIKit shows through.** A share extension's entry point is a view
controller: Apple's guide describes the principal class as `SLComposeServiceViewController` (the standard
compose sheet) or, for a custom UI, a class "based on `NSViewController` or `UIViewController`"[^share-guide].
SwiftUI's own "App extensions" page covers widgets and controls only, not share extensions[^swiftui-ext].
`UIHostingController` is the `UIViewController` that shows a SwiftUI view, since iOS 13[^hosting]. So "SwiftUI
in a share extension" means (inferred): a small `UIViewController` subclass named by
`NSExtensionPrincipalClass`, which adds a `UIHostingController` as its child. `NSExtensionPrincipalClass` and
`NSExtensionMainStoryboard` are mutually exclusive[^principal], so the storyboard (an XML file made for a
visual editor) can be dropped.

`SLComposeServiceViewController` does not fit boppin anyway: it is a text field with a Post button, and
boppin's share entry shows progress and then a result.

### Android: Compose or Views

Google is explicit (measured):

- "Android is now Compose-first." Compose "is replacing the View toolkit"[^compose-first][^develop-ui].
- "We now consider the View toolkit (for example, classes in android.widget such as TextView and ListView) to
  be in maintenance mode — this means that it will only receive highly critical fixes." The View-based Jetpack
  libraries (RecyclerView, ViewPager and others) and Material Design Components for Views are in maintenance
  mode too, with no new features[^compose-first].
- Every Views page carries the banner "Jetpack Compose is the recommended UI toolkit for Android"[^views-banner].
- The page on receiving shared data is written for Compose: "Receiving shared data in an app using Compose
  involves declaring intent filters in your manifest"[^receive].

For a text-edited repo, Compose also removes the layout XML: the whole UI is Kotlin.

### Gaps that matter for these screens

| Screen part | iOS (SwiftUI) | Android (Compose) |
|---|---|---|
| Cover image from a URL | `AsyncImage`, built in, iOS 15+[^asyncimage] | Nothing built in. Google's docs point to third-party Coil or Glide[^images]. Coil 3.6.3 needs `coil-compose` and a network module such as `coil-network-okhttp`[^coil] |
| Paste box | `TextField`; pasting through the system (keyboard, edit menu, `PasteButton` on iOS 16+) counts as user intent[^pastebutton] | `TextField`; `LocalClipboard` replaces the deprecated `LocalClipboardManager`[^clipboard-compose] |
| Reading the clipboard without a tap | The system tells the user when an app reads another app's pasteboard content without user intent (iOS 14+). `UIPasteboard`'s pattern detection can say "this looks like a URL" without that notice[^pasteboard] | On Android 12+ a toast says "APP pasted from your clipboard" the first time an app reads another app's clip. Reading only the clip's description shows none[^a12] |
| Copy | `UIPasteboard.general` | On Android 13+ the system shows its own copy confirmation, so the app must show a toast only on Android 12L and lower[^copy] |
| Share the short link | `ShareLink`, iOS 16+[^sharelink] | `Intent.createChooser()`. Text preview from Android 10, custom actions from Android 14[^send] |
| Suggestions list | `List` | `LazyColumn` |
| HTTP and JSON | `URLSession` and `Codable`, built in | `HttpURLConnection` and `org.json` are in the platform; the usual choice is OkHttp or Ktor with kotlinx.serialization (1.13.0)[^kxs], all third-party |
| Share entry | UIKit host class, see above | An activity with an `ACTION_SEND` intent filter; nothing Compose-specific[^receive] |

Inferred: the iOS app can ship with **no** third-party dependency. The Android app needs AndroidX and
Compose, and realistically one image loader and one HTTP client. Which ones is a choice for #15.

## 3. Minimum OS versions

### What the stores require

- **App Store**: since 2026-04-28 uploads must be built with Xcode 26 and the iOS 26 SDK; since 2026-09-09
  apps must target iOS 13 or later[^upcoming]. **From April 2027** uploads "must be built with the iOS &
  iPadOS 27 SDK or later, and target iOS 15 or later"[^submit]. Xcode 27 already cannot target below
  iOS 15[^xcode-support]. So the floor is iOS 15, and the build machine needs Xcode 27 on macOS Tahoe 26.6+
  by the time boppin ships.
- **Google Play**: since 2026-08-31 new apps and updates must target Android 16 (API 36) or
  higher[^target-sdk]. Play sets no minimum for `minSdk`. The floor comes from the libraries: Compose UI 1.13.0
  and Material 3 1.5.0 declare `minSdkVersion="24"` in their published manifests (measured from the AARs on
  Google's Maven)[^maven], and AndroidX's default is 24, raised yearly "to cover 99% of Android
  users"[^androidx-min]. The Compose setup page still says "API level 21 or higher"[^compose-setup]; the
  artifacts win.

### iOS: what each cut-off loses

Apple publishes one number per device class, the share on the newest measured version, and has not yet
published one for iOS 27[^adopt][^adopt-feb]. Measured:

| Measured on | iPhones on iOS 26, all devices | iPhones on iOS 26, devices from the last four years |
|---|---|---|
| 2026-02-12 | 66% | 74% |
| 2026-06-07 | 79% | 86% |

Apple gives no split of the remainder into iOS 18, 17 and older, so the loss of an iOS 17 or 18 floor cannot
be stated from a first-party source.

| Minimum | Loses | Gains for boppin |
|---|---|---|
| iOS 15 | Nothing (the floor) | Nothing; `ShareLink`, `PasteButton`, `NavigationStack` and App Intents would all need fallbacks |
| iOS 16 | Unknown, small | `ShareLink`, `PasteButton`, `NavigationStack`, App Intents[^sharelink][^pastebutton][^navstack][^appintents] |
| iOS 17 | Unknown, small | `@Observable`[^observable] |
| **iOS 18** | Unknown, small. No hardware beyond iOS 17's: iOS 18 runs on iPhone XR and XS and later[^ios18-devices] | Three OS versions to verify (18, 26, 27) instead of four or five |
| iOS 26 | At most 21% of all iPhones as of June 2026, and falling. That includes every iPhone XR, XS and XS Max: iOS 27's device list starts at iPhone 11 (iOS 26's own list was not re-read today)[^adopt][^ios27-devices] | One look only. An app built with the current SDK gets Liquid Glass on iOS 26+ and the older design on iOS 18 and earlier, so a lower floor means two looks to check in the app and in the share extension[^liquid] |

`UIDesignRequiresCompatibility` can hold an app on the old look, but Apple marks it as temporary[^compat-key].

### iOS: which API needs which version

| Need | API | Since |
|---|---|---|
| Entry in the share sheet | Share extension (`com.apple.share-services`), `NSExtensionActivationRule` with `NSExtensionActivationSupportsWebURLWithMaxCount` / `NSExtensionActivationSupportsText` | iOS 8[^activation][^share-guide] |
| SwiftUI inside it | `UIHostingController` | iOS 13[^hosting] |
| boppin.de links open the app | Universal links: `applinks` in `/.well-known/apple-app-site-association` plus the Associated Domains entitlement | iOS 9[^applinks]. Since iOS 14 devices fetch the file through Apple's CDN, which asks the site within 24 hours; devices re-check about weekly[^assoc] |
| Receive the link in SwiftUI | `onOpenURL` | iOS 14[^onopenurl] |
| Actions for Shortcuts, Siri, Spotlight, the Action button | App Intents | iOS 16[^appintents] |

App Intents do **not** add an entry to another app's share sheet: the share entry needs the extension.
What the extension may do after making the short link is #4's question.

### Android: what each cut-off loses

Google's distribution data, dated 2026-10-01 (measured; the listed rows sum to 99.9%)[^dist]:

| `minSdk` | Android | Devices at or above | Loses | What starts here |
|---|---|---|---|---|
| 24 | 7.0 | 99.4% | 0.5% | Floor of current Compose |
| **26** | 8.0 | 99.0% | 0.9% | Adaptive icons, whose layers may be vectors[^adaptive]. Inferred: with this floor the launcher icon is XML only, with no bitmap fallback for older versions |
| 28 | 9 | 97.0% | 2.9% | |
| 29 | 10 | 93.9% | 6.0% | The current Sharesheet: text preview (`EXTRA_TITLE`), Sharing Shortcuts[^send][^direct] |
| 30 | 11 | 88.2% | 11.7% | |
| 31 | 12 | 77.7% | 22.2% | Links open only in an app verified for the domain, else in the browser[^a12-links]; clipboard toast[^a12] |
| 33 | 13 | 68.1% | 31.8% | System copy confirmation[^copy] |
| 34 | 14 | 56.3% | 43.6% | Custom Sharesheet actions[^send] |

Shares by version: 17: 0.9%, 16: 25.4%, 15: 14.7%, 14: 15.3%, 13: 11.8%, 12: 9.6%, 11: 10.5%, 10: 5.7%,
9: 3.1%, 8.1: 1.5%, 8.0: 0.5%, 7.x: 0.4%, 6: 0.3%, 5.1: 0.2%[^dist].

### Android: which API needs which version

| Need | API | Since |
|---|---|---|
| Entry in the share sheet | `<intent-filter>` for `ACTION_SEND` with `text/plain` | API 1. From Android 10 the Sharesheet uses only the application's own icon, and Google asks that the app's name and icon alone make the entry clear[^receive] |
| Direct Share targets | Sharing Shortcuts through `ShortcutManagerCompat` | Android 10 natively; they stand for a person or a conversation[^direct][^receive]. boppin has neither, so it needs none |
| boppin.de links open the app | Android App Links: `android:autoVerify="true"` plus `/.well-known/assetlinks.json` | Android 6 (API 23)[^applinks-android]. Android 12 made verification decisive, see table. Android 15 adds Dynamic App Links, where the server file can narrow which paths open the app without an app update[^applinks-android] |
| Large screens | Apps targeting API 36 have orientation, resizability and aspect-ratio limits ignored on screens 600dp and wider; the opt-out ends when targeting API 37[^a16][^a17b] | Applies now, through Play's target requirement |
| Edge to edge | Enforced when targeting API 35, no opt-out when targeting API 36; `enableEdgeToEdge()` covers older versions[^a16][^edge] | |

Both link features need a file served by the Worker under `/.well-known/`. What happens on a tap is #9's
question.

## 4. Project format in git

### iOS

**New since the ticket was written: Xcode has a first-party JSON project format.** Xcode 27.2 "supports a
JSON-based project format (`.xcproj`) that's more readable, merge-friendly, and easier for coding agents to
edit"[^xcode272-rn]. Apple's article and repository[^xcproj-doc][^xcproj-repo][^xcproj-goals] say (measured):

- In Xcode 27.2+ `project.xcproj` is the **default** for new projects. It sits inside the `.xcodeproj` folder
  where `project.pbxproj` used to. It "is compatible with Xcode 27 and later", so not with Xcode 26. Xcode 27
  supports both formats.
- It is the same project model in a different text form, designed so that "one edit in the UI results in one
  diff hunk". Target membership is written next to the file, not in a separate list, and values equal to the
  default are left out.
- The format is open source: `apple/xcode-project-format` (Apache 2.0, tag 0.1.0, created 2026-09-15) is the
  Swift library Xcode itself uses to read and write it, with a small CLI, `xcprojformatter`. Its CI builds on
  Linux, and the README says it "also builds on non-Darwin platforms".
- The text is JSON5, not strict JSON, so `jq` and `JSON.parse` are not guaranteed to read it (inferred from
  "Being JSON5" in the goals document).

Xcode 16's **buildable folders** work with either format: the project "only record[s] the folder path into the
project file without enumerating the contained files", which "minimizes diffs to the project when files are
added and removed"[^xcode16-rn]. Adding a Swift file then changes no project file at all.

Build settings can leave the project file too: an `.xcconfig` is "a plain-text file" for build settings that
Apple suggests when "you want to edit build settings outside of Xcode"[^xcconfig].

| Option | Text-editable from Linux | Merges | Maintenance | Cost |
|---|---|---|---|---|
| **Checked-in `.xcodeproj`, JSON `project.xcproj`, buildable folders, `.xcconfig`** | Yes: JSON5 with documented schema; rarely touched once the two targets exist | Designed for it; and a file that rarely changes rarely conflicts | Apple, first-party, new: the format is one Xcode release old | Needs Xcode 27+ everywhere, which the App Store requires from April 2027 anyway. Some third-party tools do not read it yet (below) |
| Checked-in `.xcodeproj`, old `project.pbxproj`, buildable folders | Poorly: an old-style property list of cross-referenced 24-character IDs | Fewer conflicts than before Xcode 16, since files are not listed | Apple, still supported | The fallback if a tool cannot read `.xcproj` |
| XcodeGen: `project.yml`, project generated and git-ignored | Yes: one documented YAML file[^xcodegen-spec] | No project file in git, so "no more merge conflicts"[^xcodegen] | Active: 2.49.0 on 2026-11-25, three releases that month. Supports buildable folders (`syncedFolder`), `app-extension` targets, and `.xcproj` output as "experimental"[^xcodegen-rel][^xcodegen-spec] | A third-party tool in every build; it "requires macOS 14 and Swift 6.1 to build and run"[^xcodegen-rel], so agents on Linux can edit the YAML but never see the result; edits made in Xcode are lost unless copied back to the YAML |
| Tuist: `Project.swift`, project generated | Yes, as Swift code | No project file in git | Very active, but now "a build platform" with cache, runners and a server[^tuist] | The most machinery for the least need. Its CLI runs on Linux, but "commands that depend on Xcode (such as `tuist generate`) are not available on Linux"[^tuist-install] |
| Swift package plus a thin app target | `Package.swift` is plain Swift | Lists no files | Apple | Not an alternative on its own: the app and the share extension are Xcode targets either way, since the package manager builds libraries and executables, not app bundles or app extensions (inferred). It combines with any row above |

Third-party tools and `.xcproj` (measured from the trackers): CocoaPods/Xcodeproj, the Ruby library fastlane
uses to edit projects, has an open issue asking for support, and fastlane has an open issue on its versioning
actions[^fastlane]. `xcodebuild` is Apple's and reads the format. Keeping the version numbers in an
`.xcconfig` means no release tool has to edit the project file (inferred).

A **local Swift package** is worth having regardless, because the app and the share extension must share
code (API client, the Bop view), and a package is the text-only way to do that: Apple's guidance is to
"organiz[e] your app's codebase using local packages"[^local-pkg]. A Foundation-only target in it (models,
API client, link parsing) can also be built and tested with the Swift toolchain on Linux; SwiftUI code cannot.
Whether that is worth wiring up belongs to #7 and #16.

### Android

All of an Android project is text except the wrapper JAR and any bitmap. Google's and Gradle's conventions
(measured):

- **Version catalog**: "The best way to add and manage build dependencies is to use version catalogs, the
  method new projects use by default", in `gradle/libs.versions.toml`[^catalogs].
- **Kotlin DSL** (`settings.gradle.kts`, `build.gradle.kts`) is what the build documentation leads
  with[^build].
- **Wrapper**: "The recommended way to execute any Gradle build is with the help of the Gradle Wrapper", its
  files are to be checked in, and "adding the JAR file to version control is expected". The wrapper can pin
  the distribution's SHA-256, and Gradle documents verifying the JAR itself on GitHub[^wrapper].
- **Built-in Kotlin**: AGP 9 "introduces built-in Kotlin support and enables it by default", so the
  `org.jetbrains.kotlin.android` plugin is no longer applied[^builtin-kotlin]. Compose needs the
  `org.jetbrains.kotlin.plugin.compose` plugin, versioned with Kotlin[^compose-compiler].
- **Compile SDK**: Compose UI 1.13 raised its `compileSdk` to 37.1, which apps using it must match, and
  Compose with API 37 needs AGP 9.2.0+[^compose-ui-rn].
- **Modules**: Google's modularization guide warns that "every module brings a certain amount of overhead in
  the form of increased build complexity and boilerplate code"[^modular]. Two screens and a share entry do not
  repay that (inferred): one `:app` module. The share entry is an activity in the same module.

## 5. Shared code without a cross-OS framework

What the Worker has today (measured from the repo): `src/apps/catalog.ts` holds, per App, an id, a name, a
`searchUrl(query)` function and host lists; `src/ui/app-icons.ts` holds one 24×24 SVG mark per App (a fill
colour or `currentColor`, and a path; Spotify adds a circle), taken from Simple Icons; `src/apps/app-order.ts`
orders the Apps by the visitor's country. There is no JSON for a Bop yet.

### The Catalog and the icons

| Way | How | Judgement |
|---|---|---|
| **A JSON file read by all three builds** | Move the data (id, name, brand colour, icon path data) to one JSON file. The Worker imports it. A Node script writes each platform's assets from it, and a test fails when they are stale | Fits. Search links stay Worker-only: they are functions, and the apps receive finished links |
| The API carries it | The Bop's JSON gives each link its App name, in display order; the apps hold only icons, keyed by App id | Fits, and combines with the row above. It also answers the stale-Catalog problem below |
| Types generated from a schema | See the next table | Too heavy for a list of eleven names |

Icons per platform (measured):

- **iOS**: asset catalogs take SVG files and keep them as vectors from iOS 13[^xcode12-rn]. An asset is a
  folder with the `.svg` and a small `Contents.json`: all text. I found no documented API that draws SVG
  *data* at run time, so on iOS icons are build-time assets.
- **Android**: a `VectorDrawable` is XML whose `android:pathData` takes the same path syntax as SVG's `d`
  attribute[^vector]. It has paths and groups but no `<circle>`, so Spotify's circle must be written as a
  path. Android Studio's importer is a GUI[^vector]; for single-path marks a short script is enough
  (inferred). Compose can also parse an SVG path string at run time with `PathParser`[^pathparser].

**Stale Catalog.** A Catalog baked into an app is as old as the installed build. When the Worker gains an
App, installed apps do not know it. So either the Bop's JSON carries the names (and the apps show a generic
icon for an id they have no mark for), or the apps hide unknown Apps. This is a decision for #18.

### API types

| Way | Tools and state | Judgement |
|---|---|---|
| **Hand-written types plus shared fixtures** | `Codable` structs in Swift, `@Serializable` classes in Kotlin, the existing TypeScript types. A folder of example JSON answers that all three test suites decode | Fits an API of about three calls. No generator, no extra dependency, and a drift fails a test on the side that drifted |
| OpenAPI document as the source | Swift: `apple/swift-openapi-generator` 1.14.4, a build plugin and CLI that runs on macOS, Linux and Windows; the generated code needs its runtime and URLSession transport packages[^openapi-swift]. Kotlin: OpenAPI Generator 7.28.0, whose default client is OkHttp 4 with Moshi, with kotlinx.serialization as an option[^openapi-kotlin]. Both maintained, with releases in November 2026 | Sound when the API grows or is published for others. For v1 it adds two generators, their runtime libraries and a document to keep true |
| JSON Schema as the source | quicktype 26.0.0 (July 2026) writes Swift, Kotlin and TypeScript from one schema[^quicktype] | One tool for all three, but its output style is its own, and the last release is four months old |

## 6. Recommended baseline and runner-up

### iOS

**Baseline: SwiftUI, minimum iOS 18, Xcode 27.2+ with Swift 6.4, a checked-in `.xcodeproj` in the JSON format
with buildable folders and `.xcconfig` files, and a local Swift package for the code the app and the share
extension share.**

- SwiftUI covers every part of both screens with built-in pieces (`AsyncImage`, `ShareLink`, `PasteButton`,
  `URLSession`, `Codable`): no third-party dependency.
- The share extension's one UIKit class is fixed boilerplate; everything visible stays SwiftUI and is shared
  with the app.
- iOS 18 is the oldest version whose hardware list (XR and XS onward) still matters and that everyone on
  iOS 17 can update to for free. It keeps the verification set at three OS versions.
- The JSON project format is the only option that is first-party, text-editable, made for agents and needs no
  extra tool. With buildable folders and `.xcconfig`, the project file is written once (two targets, one
  package, the extension's embedding) and then left alone.

**Runner-up, toolkit**: UIKit for the share extension only, if #12's prototype shows the hosted SwiftUI view
misbehaving inside the extension.

**Runner-up, minimum OS**: iOS 26. It halves the looks to verify (Liquid Glass only) at the price of every
iPhone XR and XS and of everyone who has not updated: at most 21% of iPhones by Apple's June 2026 figure,
less now.

**Runner-up, format**: XcodeGen. Take it if writing the first `project.xcproj` proves impractical without a
Mac at hand, or if the release tooling of #6 cannot work with `.xcproj`. Its YAML is older, better documented
and easier to write from nothing; the price is a third-party generator on the Mac side of every build. The
plain fallback inside the baseline is the same project in the old `pbxproj` format, which Xcode 27 still
reads and writes.

### Android

**Baseline: Jetpack Compose with Material 3, `minSdk` 26, compile and target SDK 37, AGP 9.5 with built-in
Kotlin 2.4.21, the Gradle 9.9 wrapper, one `:app` module, Kotlin DSL and a version catalog.**

- Compose is what Google builds for; Views get "only highly critical fixes".
- `minSdk` 26 keeps 99.0% of devices and costs 0.4 points against the floor of 24. It buys an XML-only
  launcher icon: no bitmaps in git.
- Target SDK 37 is above Play's current requirement of 36, so the next yearly raise needs no migration
  (inferred: Play has not announced 2027's requirement).
- One module, one catalog: nothing an agent must keep consistent across files beyond one TOML.

**Runner-up, toolkit**: Views. Only if Compose's size or start-up time proves a problem in the share entry,
which nothing read here suggests.

**Runner-up, minimum OS**: Android 10 (API 29), losing 6.0% of devices. It is where today's Sharesheet
begins, so the share entry would be tested only against the system UI it was designed for.

**Runner-up, modules**: `:app` plus a pure-Kotlin `:core` (API client, models) whose tests run on a plain
JVM.

### Shared

**Baseline**: one JSON file for the Catalog's data and icon paths, with a script that writes the iOS asset
catalog entries and the Android vector drawables; hand-written API types on each side, checked against one
folder of JSON fixtures. **Runner-up**: an OpenAPI document with `swift-openapi-generator` and OpenAPI
Generator, once the API is wider than a few calls.

## 7. Where the ticket's premise does not hold

1. **The iOS format choice has a fourth option the ticket does not list**, and it is the strongest: Xcode's
   own JSON project format. A checked-in project no longer means an unreadable, conflict-prone file.
2. **"A Swift package with a thin app target" is not an alternative to a project file.** The app and the
   extension still need Xcode targets. The package is an addition.
3. **Android "sharing shortcuts" are not what boppin's share entry needs.** They are for people and
   conversations. A plain intent filter puts the app in the share sheet on every Android version. On iOS,
   App Intents likewise add nothing to the share sheet.
4. **The apps may not need the Catalog.** Hosts and search links are Worker concerns. If the Bop's JSON names
   each App, the apps need only icons, and a baked-in Catalog goes stale whenever the Worker gains an App.
5. **"Tablet layouts out of scope" (the map) cannot be fully kept on Android.** Targeting API 36, which Play
   requires, already ignores orientation and resizability limits on large screens, and the opt-out ends at
   API 37. The app need not have a tablet design, but it must hold up when stretched and rotated.
6. **Compose's stated floor is out of date in Google's own setup page** (API 21); the published libraries
   need API 24.

## Questions this surfaced for later tickets

- **#7, #11, #16**: the iOS project file must be created and first proven on a Mac with Xcode 27.2+ and
  macOS Tahoe 26.6+. Who or what does that, and can agents then keep it valid from Linux with
  `xcprojformatter` alone?
- **#6, #21**: does the release tooling read `project.xcproj`? If it edits version numbers through the
  Xcodeproj library, it may not yet.
- **#18**: does the Bop's JSON carry each App's name and the display order, and what do the apps show for an
  App id they have no icon for?
- **#15**: which third-party libraries are acceptable on Android (image loader, HTTP client, JSON), given
  that iOS needs none?
- **#14, #15**: the iOS minimum decides whether there is one look or two. Is the pre-Liquid Glass look worth
  designing and verifying for the iPhones that stop at iOS 18?
- **#14**: what is the least the Android app must do on a large or resized window?
- **#16**: Swift 6 language mode from the start, and whether the Foundation-only part of the Swift package is
  also tested on Linux.

## Not verified

- **No build was run.** No project was created in Xcode, no Gradle build was started.
- **Hand-writing a `project.xcproj` without Xcode** was not tried, nor was `xcprojformatter` run on Linux; its
  Linux support is read from the repository's README and CI file.
- **SwiftUI inside a share extension** through a hosting controller is assembled from Apple's reference pages;
  Apple documents no such recipe as a whole. #12's prototype is the proof.
- **Xcode's current share extension template** was not inspected; the description of the template comes from
  Apple's archived extension guide.
- **iOS shares below iOS 26** are unknown from first-party data, and Apple has published no iOS 27 figure.
- **Play's 2027 target API requirement** is not announced; "API 37 next" is inference from the yearly pattern.
- **Version numbers** are as published on 2026-11-30 and will move; #15 should re-read section 1 when it
  decides.

[^ios-rn]: [iOS & iPadOS Release Notes](https://developer.apple.com/documentation/ios-ipados-release-notes), Apple. Read 2026-11-30.
[^ios27-devices]: [iOS 27](https://www.apple.com/os/ios/), "iOS 27 is compatible with these devices", Apple. Read 2026-11-30.
[^ios18-devices]: [iPhone models compatible with iOS 18](https://support.apple.com/guide/iphone/iphone-models-compatible-with-ios-18-iphe3fa5df43/18.0/ios/18.0), Apple Support. Read 2026-11-30.
[^xcode-support]: [Xcode support: minimum requirements and supported SDKs](https://developer.apple.com/support/xcode/), Apple. Read 2026-11-30.
[^xcode-rn]: [Xcode Release Notes](https://developer.apple.com/documentation/xcode-release-notes), Apple. Read 2026-11-30.
[^swift-rel]: [swiftlang/swift releases](https://github.com/swiftlang/swift/releases). Read 2026-11-30.
[^a17]: [Android 17 release post](https://developer.android.com/about/versions/17/blog-release), dated 16 June 2026, Google. Read 2026-11-30.
[^studio]: [Android Studio release notes](https://developer.android.com/studio/releases), Google. Read 2026-11-30.
[^agp]: [Android Gradle plugin 9.5.0 release notes](https://developer.android.com/build/releases/gradle-plugin) and [Google Maven's index of `com.android.tools.build`](https://dl.google.com/android/maven2/com/android/tools/build/group-index.xml), Google. Read 2026-11-30.
[^gradle-rel]: [gradle/gradle releases](https://github.com/gradle/gradle/releases). Read 2026-11-30.
[^kotlin-rel]: [Kotlin releases](https://kotlinlang.org/docs/releases.html) and [JetBrains/kotlin releases](https://github.com/JetBrains/kotlin/releases), JetBrains. Read 2026-11-30.
[^bom]: [Compose BOM to library version mapping](https://developer.android.com/develop/ui/compose/bom/bom-mapping) and [Google Maven's index of `androidx.compose`](https://dl.google.com/android/maven2/androidx/compose/group-index.xml), Google. Read 2026-11-30.
[^compose-ui-rn]: [Compose UI release notes](https://developer.android.com/jetpack/androidx/releases/compose-ui), Google. Read 2026-11-30.
[^new-project]: [Creating an Xcode project for an app](https://developer.apple.com/documentation/xcode/creating-an-xcode-project-for-an-app), Apple. Read 2026-11-30.
[^planning]: [Planning your iOS app](https://developer.apple.com/ios/planning/), Apple. Read 2026-11-30.
[^swiftui]: [SwiftUI overview](https://developer.apple.com/swiftui/), Apple. Read 2026-11-30.
[^uikit]: [UIKit](https://developer.apple.com/documentation/uikit), Apple. Read 2026-11-30.
[^share-guide]: [App Extension Programming Guide: Share](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Share.html), Apple (archived documentation). Read 2026-11-30.
[^swiftui-ext]: [SwiftUI: App extensions](https://developer.apple.com/documentation/swiftui/app-extensions), Apple. Read 2026-11-30.
[^hosting]: [UIHostingController](https://developer.apple.com/documentation/swiftui/uihostingcontroller), Apple. Read 2026-11-30.
[^principal]: [NSExtensionPrincipalClass](https://developer.apple.com/documentation/bundleresources/information-property-list/nsextension/nsextensionprincipalclass), Apple. Read 2026-11-30.
[^activation]: [NSExtensionActivationRule](https://developer.apple.com/documentation/bundleresources/information-property-list/nsextension/nsextensionattributes/nsextensionactivationrule), Apple. Read 2026-11-30.
[^compose-first]: [Android is Compose-first](https://developer.android.com/develop/ui/compose/first), last updated 2026-06-22, Google. Read 2026-11-30.
[^develop-ui]: [Develop UI](https://developer.android.com/develop/ui), Google. Read 2026-11-30.
[^views-banner]: [Layouts in views](https://developer.android.com/develop/ui/views/layout/declaring-layout), Google. Read 2026-11-30.
[^receive]: [Receive simple data from other apps](https://developer.android.com/training/sharing/receive), Google. Read 2026-11-30.
[^asyncimage]: [AsyncImage](https://developer.apple.com/documentation/swiftui/asyncimage), Apple. Read 2026-11-30.
[^images]: [Loading images in Compose](https://developer.android.com/develop/ui/compose/graphics/images/loading), Google. Read 2026-11-30.
[^coil]: [coil-kt/coil README](https://github.com/coil-kt/coil/blob/main/README.md) and [releases](https://github.com/coil-kt/coil/releases). Read 2026-11-30.
[^pastebutton]: [PasteButton](https://developer.apple.com/documentation/swiftui/pastebutton), Apple. Read 2026-11-30.
[^clipboard-compose]: [androidx.compose.ui.platform](https://developer.android.com/reference/kotlin/androidx/compose/ui/platform/package-summary), `LocalClipboard`, Google. Read 2026-11-30.
[^pasteboard]: [UIPasteboard](https://developer.apple.com/documentation/uikit/uipasteboard), Apple. Read 2026-11-30.
[^a12]: [Android 12 behavior changes, all apps](https://developer.android.com/about/versions/12/behavior-changes-all), "Clipboard access notifications", Google. Read 2026-11-30.
[^a12-links]: [Android 12 behavior changes, all apps](https://developer.android.com/about/versions/12/behavior-changes-all), "Web intent resolution", Google. Read 2026-11-30.
[^copy]: [Copy and paste](https://developer.android.com/develop/ui/views/touch-and-input/copy-paste), Google. Read 2026-11-30.
[^sharelink]: [ShareLink](https://developer.apple.com/documentation/swiftui/sharelink), Apple. Read 2026-11-30.
[^send]: [Send simple data to other apps](https://developer.android.com/training/sharing/send), Google. Read 2026-11-30.
[^kxs]: [Kotlin/kotlinx.serialization releases](https://github.com/Kotlin/kotlinx.serialization/releases). Read 2026-11-30.
[^upcoming]: [Upcoming requirements](https://developer.apple.com/news/upcoming-requirements/), Apple. Read 2026-11-30.
[^submit]: [Submit your iOS apps to the App Store](https://developer.apple.com/ios/submit/), Apple. Read 2026-11-30.
[^target-sdk]: [Meet Google Play's target API level requirement](https://developer.android.com/google/play/requirements/target-sdk), Google. Read 2026-11-30.
[^maven]: `AndroidManifest.xml` inside [ui-android-1.13.0.aar](https://dl.google.com/android/maven2/androidx/compose/ui/ui-android/1.13.0/ui-android-1.13.0.aar) and [material3-android-1.5.0.aar](https://dl.google.com/android/maven2/androidx/compose/material3/material3-android/1.5.0/material3-android-1.5.0.aar), Google Maven. Read 2026-11-30.
[^androidx-min]: [AndroidX releases: Minimum SDK Version](https://developer.android.com/jetpack/androidx/versions), Google. Read 2026-11-30.
[^compose-setup]: [Compose quick start](https://developer.android.com/develop/ui/compose/setup), Google. Read 2026-11-30.
[^adopt]: [App Store: iOS and iPadOS usage](https://developer.apple.com/support/app-store/), "As measured by devices that transacted on the App Store on June 7, 2026", Apple. Read 2026-11-30.
[^adopt-feb]: The same page [as archived on 2026-02-15](https://web.archive.org/web/20260215000000id_/https://developer.apple.com/support/app-store/), measured 2026-02-12, Internet Archive. Read 2026-11-30.
[^navstack]: [NavigationStack](https://developer.apple.com/documentation/swiftui/navigationstack), Apple. Read 2026-11-30.
[^appintents]: [App Intents](https://developer.apple.com/documentation/appintents), Apple. Read 2026-11-30.
[^observable]: [Observable()](https://developer.apple.com/documentation/observation/observable()), Apple. Read 2026-11-30.
[^liquid]: [Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass), Apple. Read 2026-11-30.
[^compat-key]: [UIDesignRequiresCompatibility](https://developer.apple.com/documentation/bundleresources/information-property-list/uidesignrequirescompatibility), Apple. Read 2026-11-30.
[^applinks]: [applinks](https://developer.apple.com/documentation/bundleresources/applinks), Apple. Read 2026-11-30.
[^assoc]: [Supporting associated domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains), Apple. Read 2026-11-30.
[^onopenurl]: [onOpenURL(perform:)](https://developer.apple.com/documentation/swiftui/view/onopenurl(perform:)), Apple. Read 2026-11-30.
[^dist]: [Android Studio's distribution data](https://dl.google.com/android/studio/metadata/distributions.json), dated 2026-10-01 in the file, Google. Read 2026-11-30.
[^adaptive]: [Adaptive icons](https://developer.android.com/develop/ui/views/launch/icon_design_adaptive), Google. Read 2026-11-30.
[^direct]: [Provide Direct Share targets](https://developer.android.com/training/sharing/direct-share-targets), Google. Read 2026-11-30.
[^applinks-android]: [About App Links](https://developer.android.com/training/app-links/about) and [Verify App Links](https://developer.android.com/training/app-links/verify-applinks), Google. Read 2026-11-30.
[^a16]: [Android 16 behavior changes for apps targeting it](https://developer.android.com/about/versions/16/behavior-changes-16), Google. Read 2026-11-30.
[^a17b]: [Android 17 behavior changes for apps targeting it](https://developer.android.com/about/versions/17/behavior-changes-17), Google. Read 2026-11-30.
[^edge]: [System bars in Compose](https://developer.android.com/develop/ui/compose/system/system-bars), Google. Read 2026-11-30.
[^xcode272-rn]: [Xcode 27.2 Release Notes](https://developer.apple.com/documentation/xcode-release-notes/xcode-27_2-release-notes), "Project Format", Apple. Read 2026-11-30.
[^xcproj-doc]: [Updating your Xcode project configuration file format](https://developer.apple.com/documentation/xcode/updating-your-xcode-project-configuration-file-format), Apple. Read 2026-11-30.
[^xcproj-repo]: [apple/xcode-project-format](https://github.com/apple/xcode-project-format), README, `Package.swift` and `.github/workflows/pull_request.yml`, Apple. Read 2026-11-30.
[^xcproj-goals]: [File Format Goals](https://github.com/apple/xcode-project-format/blob/main/Sources/Library/XcodeProjectFormat.docc/Docs/file-format-goals.md), Apple. Read 2026-11-30.
[^xcode16-rn]: [Xcode 16 Release Notes](https://developer.apple.com/documentation/xcode-release-notes/xcode-16-release-notes), "buildable folder references", Apple. Read 2026-11-30.
[^xcconfig]: [Adding a build configuration file to your project](https://developer.apple.com/documentation/xcode/adding-a-build-configuration-file-to-your-project), Apple. Read 2026-11-30.
[^xcodegen]: [XcodeGen README](https://github.com/yonaskolb/XcodeGen/blob/master/README.md) and [FAQ](https://github.com/yonaskolb/XcodeGen/blob/master/Docs/FAQ.md). Read 2026-11-30.
[^xcodegen-spec]: [XcodeGen project spec](https://github.com/yonaskolb/XcodeGen/blob/master/Docs/ProjectSpec.md). Read 2026-11-30.
[^xcodegen-rel]: [XcodeGen releases](https://github.com/yonaskolb/XcodeGen/releases), 2.47.0 to 2.49.0. Read 2026-11-30.
[^tuist]: [tuist/tuist README](https://github.com/tuist/tuist/blob/main/README.md) and [Generated projects](https://docs.tuist.dev/en/guides/features/projects). Read 2026-11-30.
[^tuist-install]: [Install Tuist](https://docs.tuist.dev/en/guides/quick-start/install-tuist), "Linux support". Read 2026-11-30.
[^fastlane]: [CocoaPods/Xcodeproj issue 1052](https://github.com/CocoaPods/Xcodeproj/issues/1052) and [fastlane issue 30323](https://github.com/fastlane/fastlane/issues/30323), both open. Read 2026-11-30.
[^local-pkg]: [Organizing your code with local packages](https://developer.apple.com/documentation/xcode/organizing-your-code-with-local-packages), Apple. Read 2026-11-30.
[^catalogs]: [Add build dependencies](https://developer.android.com/build/dependencies) and [Migrate your build to version catalogs](https://developer.android.com/build/migrate-to-catalogs), Google. Read 2026-11-30.
[^build]: [Configure your build](https://developer.android.com/build), Google. Read 2026-11-30.
[^wrapper]: [Gradle Wrapper](https://docs.gradle.org/current/userguide/gradle_wrapper.html), Gradle. Read 2026-11-30.
[^builtin-kotlin]: [Migrate to built-in Kotlin](https://developer.android.com/build/migrate-to-built-in-kotlin), Google. Read 2026-11-30.
[^compose-compiler]: [Set up the Compose Compiler Gradle plugin](https://developer.android.com/develop/ui/compose/compiler), Google. Read 2026-11-30.
[^modular]: [Guide to Android app modularization](https://developer.android.com/topic/modularization), Google. Read 2026-11-30.
[^xcode12-rn]: [Xcode 12 Release Notes](https://developer.apple.com/documentation/xcode-release-notes/xcode-12-release-notes), "Added support for Scalable Vector Graphic (SVG) image assets", Apple. Read 2026-11-30.
[^vector]: [Vector drawables overview](https://developer.android.com/develop/ui/views/graphics/vector-drawable-resources) and [Vector Asset Studio](https://developer.android.com/studio/write/vector-asset-studio), Google. Read 2026-11-30.
[^pathparser]: [PathParser](https://developer.android.com/reference/kotlin/androidx/compose/ui/graphics/vector/PathParser), Google. Read 2026-11-30.
[^openapi-swift]: [apple/swift-openapi-generator README](https://github.com/apple/swift-openapi-generator/blob/main/README.md) and [releases](https://github.com/apple/swift-openapi-generator/releases). Read 2026-11-30.
[^openapi-kotlin]: [OpenAPI Generator: kotlin](https://github.com/OpenAPITools/openapi-generator/blob/master/docs/generators/kotlin.md) and [releases](https://github.com/OpenAPITools/openapi-generator/releases). Read 2026-11-30.
[^quicktype]: [quicktype/quicktype](https://github.com/quicktype/quicktype) and its [releases](https://github.com/quicktype/quicktype/releases). Read 2026-11-30.
