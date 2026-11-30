# How agents can build and verify both apps from a headless Linux machine

Research for [#7](https://github.com/IIxauII/boppin/issues/7), part of the map in
[#2](https://github.com/IIxauII/boppin/issues/2). Researched on 2026-11-30. Prices are before VAT unless
stated. US dollar prices are converted at the ECB reference rate of 2026-11-27, 1 EUR = 1.0957 USD
([ECB](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)).

Nothing was installed for this research. Each claim says whether it was **measured** (read off this
machine, or off a public CI run), **documented** (stated by the linked primary source) or **estimated**
(my judgement, not run).

## Answer in short

- **Android builds and is verified entirely on the Linux machine and on GitHub's free Linux runners.**
  No Mac and no Android Studio are needed. The fast loop needs no emulator: JVM screenshot tests and
  Google's new Android CLI render Compose screens to PNG files on the host.
- **iOS cannot be built on Linux in any way that shows a screen.** Linux can compile and test a Swift
  package of non-UI logic. Everything with SwiftUI, a share extension, a simulator or a screenshot
  needs macOS with Xcode.
- **Without a Mac, the iOS loop is GitHub's macOS runner.** This repo is public, so the runner costs
  nothing. A round trip is about 7 to 15 minutes and is batch only: the agent pushes, waits, downloads
  screenshots and the test result.
- **With a Mac reachable over SSH, the iOS loop drops to about 1 to 3 minutes** and becomes interactive
  (build, launch in a simulator, tap, screenshot). The Mac must be Apple silicon on macOS 26.6 or newer.
- **Screenshots for review come from four places**: JVM screenshot tests and `android preview render`
  (Android, no device), `adb`/`android screen capture` (Android emulator), `xcrun simctl io … screenshot`
  and XCUITest attachments (iOS simulator). All produce PNG files an agent can read and a person can
  review, as the page checks do for the web build.
- **Two things on this machine need the owner before a local emulator works**: the agent's account
  cannot open `/dev/kvm`, and there is too little free RAM to run Gradle and an emulator at once.

## This machine (measured)

| Fact | Value | Consequence |
|---|---|---|
| CPU | 4 vCPUs, x86-64, `vmx` flag present, `kvm` and `kvm_intel` loaded, nested virtualisation on | The Android emulator can use KVM. |
| `/dev/kvm` | `crw-rw---- root:kvm`; the agent's account is not in group `kvm` | The emulator cannot use KVM until someone with root adds the account to `kvm` (or adds a udev rule). Without KVM only software emulation is left, which Google calls "not supported and … very slow" and which needs an explicit opt-in variable ([emulator options](https://developer.android.com/studio/run/emulator-commandline)). |
| RAM | 7.6 GB total, about 3.4 GB available, no swap | See "RAM" below: a Gradle build and an emulator do not both fit. |
| Disk | 54 GB free | Enough. An SDK with one system image plus Gradle caches is several GB (estimated). |
| Tools | `mise` and `podman` present; no Java, Android SDK, Swift | All installable through mise, see below. |

Google's emulator docs say "You can't run a VM-accelerated emulator inside another VM"
([emulator acceleration](https://developer.android.com/studio/run/emulator-acceleration)). This machine is
a VM, but it exposes `vmx` and `/dev/kvm`, which is the same situation as GitHub's Linux runners, where
GitHub documents hardware-accelerated emulators
([changelog](https://github.blog/changelog/2024-04-02-github-actions-hardware-accelerated-android-virtualization-now-available/)).
So it should work here; **it is untested** until `emulator -accel-check` runs on this machine.

## What mise can install (measured: `mise registry`, mise 2026.11.10)

| Tool | mise name | Notes |
|---|---|---|
| JDK | `java` (core) | `java = "temurin-17"` or `"temurin-21"`; mise sets `JAVA_HOME` in tasks and `mise exec` ([docs](https://mise.jdx.dev/lang/java.html)). AGP 9.5 needs JDK 17 or newer and Gradle 9.6 ([AGP release notes](https://developer.android.com/build/releases/gradle-plugin)). |
| Android SDK | `android-sdk` (vfox plugin) | Not inspected beyond the registry entry. |
| Android CLI | `android-cli` (http backend) | Google's new agent-first CLI, see below. Also installable per user with `curl -fsSL https://dl.google.com/android/cli/latest/linux_x86_64/install.sh \| bash` ([download page](https://developer.android.com/tools/agents/android-cli/download)). |
| Gradle, Kotlin, ktlint | `gradle`, `kotlin`, `ktlint` | A project normally pins Gradle through its wrapper, so `gradle` is only needed to create it. |
| Maestro | `maestro` | Black-box UI flows with `takeScreenshot`; iOS flows need macOS ([docs](https://docs.maestro.dev/getting-started/installing-maestro)). |
| Swift | `swift` (core) | Downloads from swift.org with signature check. Linux builds exist for specific distributions; mise picks "the nearest older one in the same family", and Debian 13 is not named ([docs](https://mise.jdx.dev/lang/swift.html)). **Untested on Debian 13.** |
| macOS-side helpers | `xcodes`, `xcbeautify`, `swiftlint`, `swiftformat`, `xcodegen`, `tuist` | Only useful on a Mac or a macOS runner. |

`mise.toml` says it is "kept to plain `[tools]` and `[tasks]` so it loads without `mise trust`". The
Android SDK location can be given without an `[env]` section: Gradle reads `sdk.dir` from an untracked
`local.properties`, and the Android CLI reads `--sdk=<path>` from `~/.androidrc`
([Android CLI](https://developer.android.com/tools/agents/android-cli)).

## Android on Linux

### The SDK and Gradle without Android Studio

Two official routes exist, and Google now steers command-line users to the second:

1. **Classic command-line tools.** Download the "command line tools only" package, unpack it to
   `<sdk>/cmdline-tools/latest/`, then `sdkmanager "platform-tools" "platforms;android-36"
   "build-tools;36.0.0"` and `sdkmanager --licenses`
   ([sdkmanager](https://developer.android.com/tools/sdkmanager)). AVDs are made with
   [`avdmanager`](https://developer.android.com/tools/avdmanager). Builds are `./gradlew assembleDebug`.
2. **Android CLI** (`android`). First released April 2026, version 1.1 in November 2026
   ([release notes](https://developer.android.com/tools/agents/android-cli/release-notes)). The
   `sdkmanager` and `emulator` doc pages now carry the notice "The `sdkmanager` tool is deprecated.
   Instead, use the Android CLI `android sdk` command" (same for `emulator`). It has a Linux x86-64
   build, and an official Claude Code plugin and skill (`android init`)
   ([overview](https://developer.android.com/tools/agents)). It reports usage metrics to Google unless
   run with `--no-metrics`.

What the Android CLI gives an agent (all documented, none run here):

| Command | What it does |
|---|---|
| `android sdk install\|list\|update\|remove` | Manages SDK packages. |
| `android create` | Scaffolds a project from a template (Compose, Material 3). |
| `android build`, `android run`, `android install` | Builds and deploys; `install` pushes only changed parts of the APK. |
| `android emulator create [profile]`, `android emulator start --headless <device>`, `stop`, `list` | Creates and boots AVDs; `start` returns when the device is ready ([emulator start](https://developer.android.com/tools/agents/android-cli/commands/emulator_start)). |
| `android screen capture --output=ui.png [--annotate]` | Screenshot of the device, optionally with numbered boxes around UI elements ([screen](https://developer.android.com/tools/agents/android-cli/commands/screen)). |
| `android layout`, `android input tap\|swipe\|text …` | Reads the UI tree and drives the device; results come back as JSON. |
| `android preview list`, `android preview render :app --fqn=<preview> --output=<dir>` | Builds the target and renders Compose `@Preview` functions to PNG "without a running device, emulator, or Android Studio instance" ([preview](https://developer.android.com/tools/agents/android-cli/commands/preview), [render](https://developer.android.com/tools/agents/android-cli/commands/preview_render)). |
| Journeys | Natural-language test flows that the agent itself carries out on a device with the commands above ([Journeys](https://developer.android.com/tools/agents/android-cli/journeys)). |

### A headless emulator and its RAM

Flags for a server with no display and no GPU
([emulator options](https://developer.android.com/studio/run/emulator-commandline),
[acceleration](https://developer.android.com/studio/run/emulator-acceleration)):

```
emulator -avd <name> -no-window -no-audio -no-boot-anim -gpu swiftshader -memory 2048 -no-snapshot-save
```

- `-no-window` "is useful when running the emulator on servers that have no display".
- `-gpu swiftshader` is software rendering. The older `swiftshader_indirect` is deprecated since emulator
  36.4.9, though the Gradle Managed Devices page and the common CI action still name it.
- `-memory` accepts 1536 to 8192 MB.

RAM, the real constraint here:

- Google's stated requirement for the emulator is "16 GB RAM" and "16 GB disk space", and "if you don't
  have these specs, the emulator might still run but not smoothly"
  ([emulator](https://developer.android.com/studio/run/emulator#requirements)).
- The floor for the guest is 1536 MB; 2048 MB is a sensible minimum for a current API level (estimated).
  The emulator process adds overhead on top of the guest (estimated 0.5 to 1 GB).
- A Gradle build with the Kotlin compiler commonly takes 2 to 3 GB (estimated). Host-side screenshot
  rendering is hungry too: Google's own troubleshooting tip is `android.compose.screenshot.maxHeapSize=4g`
  ([screenshot testing](https://developer.android.com/studio/preview/compose-screenshot-testing)).
- With about 3.4 GB available and no swap, **a build and an emulator do not fit at the same time**.
  They can run one after the other (`./gradlew --stop` before booting), which makes the emulator loop
  slow and fragile, or the emulator work can go to GitHub's Linux runners, which have 4 CPUs and 16 GB
  for public repositories and cost nothing.

### Gradle Managed Devices

The Android Gradle plugin can create, boot, test on and tear down an emulator by itself: declare a
device in `testOptions.managedDevices.localDevices`, then run `./gradlew <device><Variant>AndroidTest`.
On a machine without a GPU, add
`-Pandroid.testoptions.manageddevices.emulator.gpu=swiftshader_indirect`
([Gradle Managed Devices](https://developer.android.com/studio/test/gradle-managed-devices)).

Automated Test Device images (`aosp-atd`) use less CPU and memory, but they remove SystemUI and the
bundled apps and disable hardware rendering, and "screenshot tests that depend on hardware rendering
currently aren't supported". Use them for logic-level instrumented tests, not for share-sheet checks or
screenshots.

### Screenshots without an emulator

| Option | Renders with | What it can capture | Status on 2026-11-30 |
|---|---|---|---|
| `android preview render` | Android CLI on the host | Compose `@Preview` functions, plus a component tree as JSON | New in CLI 1.1 (October 2026). No reference images or diffing: it shows, it does not assert. |
| Compose Preview Screenshot Testing | Layoutlib on the host JVM | `@Preview` functions marked `@PreviewTest`; reference images in `src/…/reference/`, HTML diff report | The standalone plugin "is no longer maintained". Its replacement is built into AGP 9.5 "test suites" and is marked experimental ([test suites](https://developer.android.com/studio/preview/compose-screenshot-testing-with-testsuites)). Tasks: `update…TestSuite`, `test…TestSuite`. |
| [Roborazzi](https://github.com/takahirom/roborazzi) | Robolectric Native Graphics on the JVM | Composables, views and **whole Activities** (`captureRoboImage`, `captureScreenRoboImage`); can generate tests from `@Preview`s | Third party, actively developed, ships an agent skill and a UI-tree JSON next to each image. Tasks: `recordRoborazziDebug`, `compareRoborazziDebug`, `verifyRoborazziDebug`; report at `build/reports/roborazzi/index.html`. |
| [Paparazzi](https://github.com/cashapp/paparazzi) | Layoutlib on the JVM | Views and composables | Third party; current line is 2.0.0-alpha. Tasks: `recordPaparazziDebug`, `verifyPaparazziDebug`. |

Roborazzi is the only one of the four that runs a whole Activity, so it can render the share-target
Activity as started by a `SEND` intent, on the JVM, with no emulator.

### Testing the share target

The app's share entry is an Activity with an `ACTION_SEND` / `text/plain` intent filter. Three levels:

1. **JVM (no emulator):** a Robolectric test starts the Activity with a `SEND` intent carrying a song
   link in `EXTRA_TEXT`, asserts on the result, and Roborazzi saves the screen.
2. **Emulator, straight to the Activity** ([adb `am`](https://developer.android.com/tools/adb#am)):

   ```
   adb shell am start -W -a android.intent.action.SEND -t text/plain \
     --es android.intent.extra.TEXT "https://open.spotify.com/track/…" -n <package>/<activity>
   adb exec-out screencap -p > share.png
   ```

   `-n` names the component, so this skips the system share sheet.
3. **Emulator, through the system share sheet:** leave out `-n` (or share from an app on the image)
   and tap the app's entry with `android input` or UI Automator. This needs an image with SystemUI,
   so not an ATD image. It is the only level that proves the app appears in the sheet.

### Android options compared

| Option | Money | Round trip | An agent can verify | It cannot |
|---|---|---|---|---|
| Unit tests and JVM screenshot tests on this machine | €0 | 1 to 3 min (estimated; Gradle warm) | Logic, every screen's look, the share Activity's handling of a `SEND` intent | Real system behaviour: the share sheet, permissions, process death |
| `android preview render` on this machine | €0 | under 1 min with `--daemon` (estimated) | What one Compose preview looks like right now | Behaviour; regressions (no references) |
| Emulator on this machine | €0, after a one-time root step for `/dev/kvm` | 1 to 2 min to boot, then under 1 min per install-launch-screenshot (estimated, untested) | The running app, the share sheet, real intents; interactive exploration with `android layout`/`input` | Anything while a Gradle build needs the RAM |
| Emulator on a GitHub `ubuntu-latest` runner | €0 on a public repo ([runner reference](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)) | about 5 to 8 min (measured on other projects, below) | Instrumented tests, the share sheet, screenshots as artifacts | Interactive exploration |
| Firebase Test Lab | €0 for 10 virtual and 5 physical runs a day, then $1 or $5 per device hour ([pricing](https://firebase.google.com/docs/test-lab/usage-quotas-pricing)) | 5 to 10 min (estimated) | Behaviour on real phones | Fast iteration; needs a Google Cloud project |

Measured GitHub job times, latest successful run of each on 2026-11-30, queue wait 2 to 6 seconds:

- [ReactiveCircus/android-emulator-runner](https://github.com/ReactiveCircus/android-emulator-runner)
  (install image, boot emulator, run a small instrumented test) on `ubuntu-latest`: 4.2 to 4.9 min per job.
  Its README calls Linux runners "2-3 times faster" than macOS ones for this.
- [android/nowinandroid](https://github.com/android/nowinandroid) (a large multi-module app):
  local tests and APKs 7.1 min; emulator tests 5.1 and 6.1 min.

## iOS without a local Mac

### What Linux can do

- **Can:** install the Swift toolchain (6.4.3 today, through
  [swiftly](https://www.swift.org/install/linux/) or mise) and build and test a **Swift package** that
  uses only the cross-platform libraries: Foundation, Dispatch, XCTest and Swift Testing
  ([core libraries](https://www.swift.org/documentation/core-libraries/)). For boppin that covers
  recognising a song link, calling the Worker's API and the models: the logic the share extension and
  the app both need.
- **Cannot:** SwiftUI, UIKit, app extensions, asset catalogs, `xcodebuild`, the simulator, code signing.
  These ship only in Xcode and Apple's SDKs, and
  [Xcode runs only on macOS](https://developer.apple.com/support/xcode/).
- **[xtool](https://github.com/xtool-org/xtool)** (third party; 1.24.0 stable, 2.0 in beta) builds
  SwiftPM-based iOS apps on Linux and installs them on a USB-connected iPhone. It needs Apple's SDK
  taken from an Xcode download, which Apple licenses for Apple hardware, and Linux has no simulator, so
  it yields a compile check and no screenshot. Not a verify loop. (Its docs site did not load during
  this research; the SDK requirement is from memory of those docs.)

### A Mac reached over SSH

**Which Mac:** Xcode 27 (27.2 is current) needs macOS Tahoe 26.6 or later
([Xcode support matrix](https://developer.apple.com/support/xcode/)) and, per its release notes as
reported, Apple silicon only ([forum thread](https://developer.apple.com/forums/thread/829619)); I did
not read the release notes themselves. The App Store today requires Xcode 26 or later
([upcoming requirements](https://developer.apple.com/news/upcoming-requirements/)). So: any Apple
silicon Mac that runs macOS 26.6. An Intel Mac is a dead end. 16 GB RAM is the sensible floor for Xcode
plus a simulator (estimated).

**Everything needed is command line** (from the tools' built-in help and Apple's docs; not run here):

```
xcodebuild -downloadPlatform iOS
xcodebuild -scheme <scheme> -destination 'platform=iOS Simulator,name=iPhone 17' build
xcodebuild test -scheme <scheme> -destination '…' -resultBundlePath out/Test.xcresult
xcrun simctl boot "iPhone 17"
xcrun simctl install booted <path>.app
xcrun simctl launch booted <bundle id>
xcrun simctl openurl booted "https://boppin.de/…"
xcrun simctl io booted screenshot out/screen.png
xcrun xcresulttool export attachments --path out/Test.xcresult --output-path out/attachments
```

`xcodebuild -downloadPlatform` and `-runFirstLaunch` are documented in
[Downloading and installing additional Xcode components](https://developer.apple.com/documentation/xcode/downloading-and-installing-additional-xcode-components).
Simulator builds need no signing identity and no paid developer account.

**The SSH catch:** UI tests and the simulator need a graphical (Aqua) session. Apple's testing guide
says: "To ensure that an Aqua session is created for an `ssh` login, you must have a user logged in on
the remote macOS host system", and then "running `xcodebuild` from an `ssh` login works for all types of
tests" ([Automating the Test Process](https://developer.apple.com/library/archive/documentation/DeveloperTools/Conceptual/testing_with_xcode/chapters/08-automation.html),
an archived document). An Apple engineer's current advice is more cautious: start GUI work from a
LaunchAgent in the user's GUI domain rather than from SSH
([forum thread](https://developer.apple.com/forums/thread/765060)). In practice: turn on automatic login
for the build user, and if tests misbehave over SSH, run them through a LaunchAgent. Untested here.

**Tools made for agents:**

- **[MobileBuildMCP](https://github.com/getsentry/MobileBuildMCP)**, which is XcodeBuildMCP under its new
  name (the old GitHub path redirects; maintained by Sentry, MIT, v2.7.1). An MCP server **and a plain
  CLI** (`mobilebuildmcp simulator build`, `simulator test`, …) for building, testing, simulator control,
  screenshots and UI automation, with optional agent skills. Needs macOS 14.5+, Xcode 16+. It sends
  error telemetry to Sentry unless `MOBILEBUILDMCP_SENTRY_DISABLED=true`. The CLI form suits an agent on
  Linux that runs commands on the Mac through `ssh`; the MCP form suits an agent running on the Mac.
- **Apple's own Xcode MCP server**: `claude mcp add --transport stdio xcode -- xcrun mcpbridge`
  ([Apple docs](https://developer.apple.com/documentation/xcode/giving-external-agents-access-to-xcode)).
  It needs Xcode open with the project loaded and a setting switched on in Xcode's Intelligence settings,
  so it fits a Mac someone sits at, not a headless one.

### Testing the share extension in a simulator

- No `simctl` command starts an extension by itself (from `simctl`'s command list; not re-checked on a
  Mac). An extension only runs when a host app presents the share sheet and the user picks it.
- **XCUITest can do that**: open a host app that shares a URL (Safari in the simulator shares the page's
  URL, which is the input boppin's extension takes), tap Share, tap the extension's entry, then assert
  on and screenshot the extension's UI. A widely copied helper does exactly this
  ([gist](https://gist.github.com/AvdLee/719b2de80d74fc503ca1c64a23706d93)). The share sheet's element
  tree changes between iOS versions (a comment on that gist reports the entries stopped being named
  buttons), so expect to maintain this test per iOS version and keep it to one smoke test.
- **Keep the rest out of the share sheet:** put link handling in the Swift package (tested on Linux and
  macOS), and build the extension's screen as a SwiftUI view that both a snapshot test and the extension
  host. Then the fragile XCUITest only has to prove the wiring.
- Music apps are not in the simulator, so "share from Spotify" itself can only be checked on a phone.

### Seeing the UI

| Source | How | Notes |
|---|---|---|
| Running app | `xcrun simctl io booted screenshot <file>.png` | Whatever is on the simulator's screen, including the share sheet. |
| UI tests | `XCUIScreen.main.screenshot()` added as an `XCTAttachment`; exported from the `.xcresult` bundle | One image per step of a flow. |
| Snapshot tests | [swift-snapshot-testing](https://github.com/pointfreeco/swift-snapshot-testing) writes reference PNGs to `__Snapshots__/` beside the tests | Needs a simulator. "Snapshots must be compared using the exact same simulator", so references must be recorded in one fixed environment (the CI runner, or the Mac, not both). |
| Agent tools | MobileBuildMCP's screenshot and UI-automation tools | Same simulator, structured output. |

### iOS options compared

| Option | Money | Round trip | An agent can verify | It cannot |
|---|---|---|---|---|
| Swift package on this machine | €0 | under 1 min (estimated) | Non-UI logic | Anything visible |
| GitHub `macos-26` runner | €0 while the repo is public: "free and unlimited on public repositories" ([runner reference](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)). Private: $0.062 (€0.057) per minute ([pricing](https://docs.github.com/en/billing/reference/actions-runner-pricing)) | 7 to 15 min (measured base of 6.5 min, below, plus app build and UI tests, estimated) | Build, unit, snapshot and UI tests, the share extension through the share sheet; screenshots and the `.xcresult` as artifacts, fetched with `gh run download <run id>` ([docs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)) | Interactive exploration; quick visual iteration. The runner is an M1 with 3 CPUs and 7 GB. |
| Own Mac over SSH | Hardware only, see below | 1 to 3 min (estimated) | Everything a simulator can show, interactively | Real-device behaviour, sharing from a real music app |
| Rented Mac | See below | 1 to 3 min (estimated), same as an own Mac | Same | Same |

Measured: [pointfreeco/swift-snapshot-testing](https://github.com/pointfreeco/swift-snapshot-testing)'s
latest successful CI run on 2026-11-30 took 6.5 min for its iOS simulator job (runner label `xcode-27`)
and 1.9 min for its macOS job, with 2 to 3 seconds of queueing. The `macos-26` image ships Xcode 26.0.1
to 26.6 (default 26.6) with iOS 26.2, 26.4 and 26.5 simulators, plus `xcbeautify` and `fastlane`
([image contents](https://github.com/actions/runner-images/blob/main/images/macos/macos-26-arm64-Readme.md));
the runner reference also lists an `xcode-27` label.

### Mac hosts and their prices

Apple's licence sets a 24-hour minimum on any Mac rental (AWS: "24-hour minimum allocation period",
required by "the Apple macOS Software License Agreement",
[EC2 Mac](https://aws.amazon.com/ec2/instance-types/mac/)), so no provider offers a Mac by the minute.

| Host | Price | Minimum | Notes |
|---|---|---|---|
| GitHub macOS runner | €0 (public repo) | none | Not a host an agent can log in to. |
| [Scaleway Apple silicon](https://www.scaleway.com/en/pricing/apple-silicon/) | M1 €0.11/h (€75/month); M2 €0.17/h; M2 Pro €0.21/h (€139/month); M4 16 GB €0.22/h (€149/month); M4 32 GB €0.29/h (€199/month); M4 Pro €0.49/h (€335/month) | 24 hours (€2.64 for an M1 day, €5.28 for an M4 day) | Paris. Figures as returned by search extracts of Scaleway's pricing pages; the pages refused automated fetching, so **check before ordering**. |
| [OakHost](https://www.oakhost.com/mac-mini-hosting) | M1 8 GB €70; M1 16 GB €80; M2 16 GB €95; M4 16 GB/512 GB €115; M6 16 GB €120 per month | Not stated | German data centres. **Every plan was out of stock on 2026-11-30.** |
| [MacStadium](https://www.macstadium.com/pricing) | M2 8 GB $109 (€99); M4 16 GB $149 (€136); M4 24 GB $249 (€227) per month | Monthly, billed in USD | Data-centre locations not on the pricing page. |
| [AWS EC2 Mac](https://aws.amazon.com/ec2/instance-types/mac/) | `mac-m4.metal` about $1.48/h in Frankfurt, $1.23/h in US East (third-party price tables, not AWS's page): about €32 per 24-hour allocation, about €980 a month | 24 hours | The dearest route by far. |
| Hetzner | Unknown | Unknown | Its docs still describe a Mac mini M1 in the ["Apple and RX" server line](https://docs.hetzner.com/de/robot/dedicated-server/server-lines/apple-rx-server/); I found no page showing it can be ordered today. |
| Own Mac mini | New Mac mini (M6, 16 GB, 256 GB): list price reported as €1,049 incl. VAT, with offers around €999 ([Macwelt](https://www.macwelt.de/article/3220006/apple-sprengt-beim-mac-mini-m6-den-preis.html)). Used and refurbished M1 to M4 units: **prices not established in this research**. | one-off | Any Apple silicon model on macOS 26.6+ works. Break-even against a €75 to €149/month rental is 7 to 14 months for a new unit, sooner for a used one. |

## Recommended loops

### Android (the same with or without a Mac)

1. **Every change, on this machine, no emulator:** `./gradlew testDebugUnitTest` plus JVM screenshot
   tests that write PNGs (Roborazzi, because it also renders the share Activity from a `SEND` intent),
   and `android preview render` when the agent just wants to look at one screen. 1 to 3 minutes, €0.
2. **Before a PR, on a GitHub Linux runner:** boot an emulator, run the instrumented tests, start the
   share Activity with `am start -a android.intent.action.SEND`, go through the real share sheet once,
   upload the screenshots as artifacts. About 5 to 8 minutes, €0.
3. **Optional, on this machine:** a local headless emulator for interactive exploration. Only worth it
   after the owner grants `/dev/kvm` access and frees RAM (more memory or swap).

### iOS without a Mac

1. **Every change, on this machine:** `swift build` and `swift test` on the shared Swift package. Under
   a minute, €0, logic only.
2. **Every UI change, on a GitHub macOS runner:** a workflow started on the branch that builds, runs
   unit, snapshot and UI tests (including the one share-sheet smoke test) and uploads screenshots and
   the `.xcresult`. The agent waits with `gh run watch`, downloads with `gh run download`, and looks at
   the PNGs. 7 to 15 minutes per look, €0 while the repo is public.
3. **If that latency hurts during UI-heavy weeks:** rent a Scaleway or OakHost Mac mini by the day or
   month (about €3 to €5 a day, €70 to €150 a month) and use the with-Mac loop.

### iOS with a Mac reachable over SSH

1. **Every change, on this machine:** the same Swift package tests.
2. **Every UI change, on the Mac over SSH:** sync the branch, `xcodebuild` (or `mobilebuildmcp`) to
   build and test, `simctl` to launch and screenshot, copy the PNGs back. 1 to 3 minutes. Needs
   automatic login on the Mac so SSH gets a GUI session.
3. **Before a PR, on a GitHub macOS runner:** the same workflow as the no-Mac case, as the gate that
   does not depend on one machine. Record snapshot references there, not on the Mac, because snapshots
   only match on the exact simulator that recorded them.

### Getting screenshots to a reviewer, both platforms

This repo's rule is that screenshots never go on `main`; they live on the `screenshots` branch, one
folder per commit. Emulator, simulator and preview-render PNGs fit that rule as they are. Reference
images of screenshot tests do not: Roborazzi, Paparazzi, AGP's screenshot tests and
swift-snapshot-testing all expect their references in the source tree. That conflict needs a decision
(see below).

## What this research did not settle

- Whether the emulator boots acceptably under nested virtualisation on this machine, and how long a
  local Gradle build of the real app takes. Both need an install to measure.
- Whether mise's Swift build works on Debian 13.
- Every "estimated" round-trip time above.
- Scaleway's and AWS's prices as shown on their own pages, and used Mac mini prices.
- Whether XCUITest can still pick an extension out of the share sheet on the iOS 26 and 27 simulators.

## Questions this raises for later decisions

1. **Reference screenshots versus "screenshots never go on `main`".** Screenshot tests that assert need
   committed references. Either relax the rule for test references, or use screenshot tools in
   record-only mode and review the PNGs on the `screenshots` branch without automatic diffing.
2. **Which Android screenshot tool:** Roborazzi (third party, renders Activities), AGP's built-in
   screenshot tests (official, experimental) or only `android preview render` (official, no assertions).
3. **Local emulator or CI only:** does the owner want to grant `/dev/kvm` access and add RAM or swap, or
   keep emulator runs on GitHub's runners?
4. **Is there a Mac?** It must be Apple silicon on macOS 26.6+. If not, is 7 to 15 minutes per iOS UI
   look acceptable, or is a rented Mac worth €70 to €150 a month during the iOS build?
5. **Telemetry of the agent tools:** the Android CLI and MobileBuildMCP both report usage or errors to
   their makers by default; both have an off switch.
6. **Workflows per platform:** merging to `main` deploys the Worker whatever changed, and macOS minutes
   are free only while the repo stays public. App workflows need path filters and their own triggers.
7. **A real phone:** neither the emulator nor the simulator has Spotify or Apple Music installed, so
   "share from the music app" needs a device check by a person on each platform before release.
