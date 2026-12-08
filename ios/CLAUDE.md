## The iOS boppin app

SwiftUI, iOS 26 and up, Swift 6 language mode, no third-party dependency. iPhone only; on an iPad it
runs in compatibility mode.

- `Boppin.xcodeproj/project.xcproj`: the project, in Xcode 27.2's JSON format, written by hand.
  Its folders are buildable folders: a file added to `App/` is in the boppin app with no project edit.
- `Config/*.xcconfig`: the build settings, the bundle ID and the version numbers. A setting goes
  here, not in the project file, so no release step edits it; the project keeps only each target's
  `Info.plist` path, product name and a reference to the bundle ID, the boppin app's entitlements file, and the UI tests' and the Share
  entry's targets what makes them one (the app the tests test, their generated `Info.plist`; the
  extension's `SKIP_INSTALL` and `APPLICATION_EXTENSION_API_ONLY`).
- `App/`: the boppin app's code, its `Info.plist`, privacy manifest (`PrivacyInfo.xcprivacy`) and
  asset catalog. The wordmark is boppin.de's (`LOGO` in `../website/src/layout.ts`), copied as an SVG:
  a change there is copied here. The app icon (`AppIcon.appiconset`) is the record in
  `../website/public/favicon.svg` on white, written by `../tools/icons.ts`: a change to the record
  is drawn again with `mise run //tools:icons`, and `mise run check` fails until it is.
  The music apps' marks in `App/Assets.xcassets/MusicApps/` (image
  `MusicApps/<music app id>`) are written from the Catalog's by `mise run //libs/catalog:ios-marks`, never
  by hand; `mise run check` fails while they differ from the Catalog's. A mark in the ink is a template,
  tinted like text; the others keep their colours, with a dark variant where boppin.de has one.
- `BoppinKit/`: a local Swift package for what the boppin app and its share entry share, with its unit
  tests. Its `Localizable.xcstrings` holds every text in English and German; `../libs/texts`
  writes it from the texts files, so a text changes there, never here (see "Texts" in
  `../docs/development.md`). `Texts` reads it, and the system picks the language: the app's
  `Info.plist` lists `en` and `de` in `CFBundleLocalizations`, and the Share entry's must too.
  `App/en.lproj` and `App/de.lproj` hold only the app's name: they give the app's own bundle both
  languages, for the App Store's list of them, which the iOS Build workflow checks and the release reads
  back from App Store Connect after each upload (#163).
- `Share/`: the Share entry, a share extension embedded in the boppin app as `Share.appex`, named "boppin"
  in the share sheet, where it shows the boppin app's icon. `ShareViewController` is its entry point: a
  UIKit class hosting the SwiftUI `ShareScreen` and opening the Second share sheet. What it does lives in
  `ShareEntry` and `SharedText` in BoppinKit, where unit tests reach it: after 2 s it says the music app is
  taking a while, at 15 s it gives up as the music app not answering. `ShareScreen` and `TurningRecord` are in
  BoppinKit too, so the boppin app shows them as well. It never logs the shared text, and keeps it in memory only
  for Try again. It never writes the clipboard: copying is the Second share sheet's own Copy.
- Claimed links: `App/Boppin.entitlements` claims `boppin.de` through Associated Domains in every build, and
  `ClaimedLink` in BoppinKit follows Apple's claim file (`../website/public/.well-known/apple-app-site-association`):
  a change to that file fails `theRuleIsTheClaimFiles` until the rule follows.
  `App/ClaimedLinkScreen.swift` takes a link in `onOpenURL` and shows it; `ClaimedLinkOpening` reads the bop
  (`GET /api/v1/bops/<id>`) and Auto-opens by `AutoOpen`, boppin.de's rule. The claim is turned off with iOS's own long-press on a link.
- `UITests/`: the UI tests the iOS Screens and iOS Devices workflows run, one `capture` per boppin
  screen, and `lookAt` for a system one; and `LiveTests`, which the iOS live test workflow alone runs.
  What more than one test does, such as sharing from Safari or keeping a screen, is an
  `extension XCTestCase` in a file of its own. `openClaimedLink` (`UITests/ClaimedLinks.swift`), the live test's,
  opens a short link from the home screen through the real association; where the simulator has none, Safari takes
  it, and the link is handed to the boppin app directly, which the test says in its log and in a
  `claimed-link-hand-off` attachment. On GitHub's simulators it always is: their builds are signed for no team, and
  the claim file names the team's app ID. The Screens tests hand it over directly with `handClaimedLink`, no Safari.
  Handing it over relaunches the boppin app.
- `references.txt`: one line, the commit whose `references/ios/<sha>/` on the `screenshots` branch the
  iOS Screens workflow compares with. Empty until the first set is recorded.
- `package.json` and `release.config.mjs`: no Node project; they tell the iOS release workflow
  (`../.github/workflows/ios-release.yml`) the boppin app's folder, its tags and its version rules.
- `Gemfile`, `Gemfile.lock` and `fastlane/`: the release's upload job, the only one with the App Store Connect
  key and the signing secrets. `fastlane/ExportOptions.plist` tells `xcodebuild -exportArchive` to sign with the
  distribution certificate and the App Store profiles, and the `testers` lane in `fastlane/Fastfile` sends the build to TestFlight, and the `review` lane, once the
  owner has switched submission on, to App Review. fastlane never builds:
  its `build_app` crashes on this project's JSON format. See "Release the iOS app" in
  `../docs/development.md`. `fastlane/metadata/` is the App Store listing's text, which
  `../libs/texts/generate.mjs` writes from the texts files: a listing text changes there, never here.

Nothing native runs on the Linux machine: no Xcode, no Swift, no simulator. The iOS Build workflow
(`../.github/workflows/ios-build.yml`) builds and checks the boppin app on GitHub's runners, on every
PR: it runs `swift test` in `BoppinKit/` on the runner's macOS and builds the boppin app with Xcode
27.2 for the simulator. It skips that work when `mise run --affected` finds the iOS boppin app
unaffected, and its last job, "iOS Build", is a required check on `main`. Read a failure in the run's
log (`gh run view <id> --log-failed`). `mise run check` builds nothing here.

### Screens

To see what the boppin app looks like, put the `screens` label on the PR (`gh pr edit <n> --add-label
screens`); to run it again on a later commit, take it off and put it back. The iOS Screens workflow
(`../.github/workflows/ios-screens.yml`) runs `UITests/` on an iPhone simulator with the newest iOS,
light and dark, with the status bar fixed at 9:41, records a video, audits each screen's accessibility, and
compares each screen with its reference (`../tools/compare/`). A screen that differs, a screen with no
reference, or a reference with no screen fails the run. Run it when you want to see something, and once on the
PR's last commit before it is ready.

- The run is `plan`, then two jobs side by side, each on a simulator of its own, then `compare`. `light` runs
  every test whole. `dark` is for the pictures: a tap does in dark what it does in light, so there a test
  stops after its last `capture` (`if picturesOnly { return }`), and a test that takes no picture starts with
  `try XCTSkipIf(picturesOnly, …)`. No test may count on what another left on the simulator.
- Neither job runs the tests that leave the boppin app for Safari, which the workflow names in
  `LEAVE_FOR_SAFARI`: Safari's first launch on a simulator just booted outlasted their waits often, and
  seldom for a reason in the PR. A new test that leaves for Safari starts with `warmUpSafariOnce()` and is
  named there; the run fails until a rename of one of them is followed there.
- Every night on `main` the workflow runs two other jobs: `largest-text`, light at the largest text size, and
  `safari`, the tests in `LEAVE_FOR_SAFARI`. Their screens are audited and saved to the run
  (`ios-screens-largest-text`, `ios-screens-safari`), never compared, so they have no references. The
  `screens-nightly` label starts the same two jobs on a PR: put it on one that changes how text grows, the
  Share entry, "next time?" or Auto-open, and look at the screens. A failed nightly run is read like any
  other (`gh run list --workflow ios-screens.yml --event schedule`), and fixed in a PR of its own.
- A test that fails is run once more in the same job, here and in iOS Devices, and the job passes when it
  passes then: a slow runner's first launch of Safari or of the boppin app has outlasted a test's wait. The
  run then carries a warning naming the test; a test named there often needs a fix, not the second run.
- `mise run //tools:ui-test-failures` counts from the jobs' logs, per job and test, how often each test failed
  and how often it failed, then passed, in both workflows' runs of the last 30 days, with what it said: run it
  before changing a test's wait, the second run or which tests a job runs.

- The app in a Screens run talks to the stand-in server (`../tools/stand-in/`), which serves the libraries'
  saved answers, and a hand-written one to a paste that names it; its record stands still and the Paste box
  hides its blinking cursor: the workflow passes `BOPPIN_API_BASE` and `BOPPIN_SCREENS_RUN=YES`, which reach
  the code as `BuildSettings` in BoppinKit. They are build settings because a UI test's launch arguments never
  reach the share entry. A screen that reads the API, or draws something that moves on its own, reads them
  there. Each launch in a Screens run starts with no Saved music app (`BoppinApp`), so a test that saves one
  never reorders another test's Bop page, and past the first-open slides with "next time?" still to ask, so the
  slides cover no other test's screen; a test launches with `BOPPIN_FIRST_OPEN=YES` in `launchEnvironment` to
  start as a new person, and with `BOPPIN_KEEPS_SAVED_MUSIC_APP=YES` to keep the Saved music app across the
  relaunch that handing over a Claimed link makes.
- A Screens run never waits on the internet, which failed now and then on the runners: the Bop page shows the
  drawn record in place of the cover, as do the Suggestions, and a music app's link, tapped or Auto-opened,
  opens in Safari at the stand-in's `/music-app-link?to=<link>` (`BuildSettings.musicAppLink`), which answers it with a 404.
- The Share entry's own screens are reached without a share sheet: in a Screens run, the boppin app launched
  with `-ShareEntry <text>` shows them for that text shared (`App/ShareEntryForScreens.swift`); every other
  build ignores it. A `https://stand-in.test/<name>` text names the stand-in's answer, and a hand-written one
  with `holdSeconds` holds it, for the wait.
- A Claimed link's screens are reached through `https://boppin.de/s/<id>`: the boppin app reads the bop from the stand-in,
  which answers `Ab3dE9xZ` with the saved known bop, `AAAAAAAA` as missing, and the share IDs of the hand-written
  reads in `../libs/bop/answers/by-hand/v1/bops/read/` with them (`HeldRead` held 15 s, `NoAnswer` with no connection).
- Every `capture` is audited with Xcode's accessibility audit (`UITests/AccessibilityAudit.swift`): labels,
  contrast, Dynamic Type and clipped text. An issue fails the test, naming the check and the element. Fix it;
  only an issue that isn't one for a person using large text or VoiceOver goes in `falseAlarms`, with
  the check, the element and why it is false, and `onlyAtLargestText` when only that size causes it. Text
  scrolled under the navigation bar passes contrast on its own (`isUnderTheBar`). The iOS Devices workflow
  doesn't audit.
- Text in the boppin app and the Share entry takes its font from BoppinKit's `scaledFont`: boppin.de's size at
  the default text size, growing with the person's. Text that steps back is BoppinKit's `.muted`, boppin.de's
  `--muted`: the system's `.secondary` fails the contrast check.
- The nightly largest-text job is for the Paste box, the Bop page and the Share entry: a test of any other
  screen, or of a system screen, starts with `try XCTSkipIf(largestText, …)`. Its screens are named
  `ios-<screen>-largest-text-light.png`.
- The store listing's two screens of the boppin app, Song search and the Bop page for "Blade Runner Blues" by
  Vangelis, are `ios-listing-<song-search|bop-page>-<en|de>-light.png` among the light job's screens, compared
  like any other; the tool that lays out the listing's images (`../tools/listing/`, spec #54) takes them from there. Their tests launch the boppin app in each language
  (`-AppleLanguages`) and with `BOPPIN_NO_STATUS_BAR=YES`, which hides the status bar in a Screens run alone, and
  skip themselves in the dark and largest-text jobs. Song search types `vangelis blade`: the stand-in answers words
  with the answer named for them (`../libs/paste/answers/saved/v1/suggestions/vangelis-blade.json`), so the Paste
  box shows what a person types. The Bop page is `../libs/bop/answers/saved/v1/bops/store-listing-song.json`.
- A screen that isn't boppin's own, such as the system's share sheet, is taken with `lookAt`, not `capture`:
  it goes to `looked-at/`, to be looked at, never compared nor audited.
- The run saves `ios-screens` to itself: `screens/` (what was compared), `looked-at/`, `diffs/` (differing
  pixels in magenta) and `commit.txt`, the PR branch's commit the pictures are of.
  `gh run download <run-id> -n ios-screens -D <folder>`. Each job's `screens.mp4`, `stand-in.log` and
  `.xcresult` are in `ios-screens-<job>`.
- Look at them, push the ones the PR should show to `screenshots/<sha>/` on the `screenshots` branch as
  `.webp`, and link them in the PR (`git show origin/screenshots:CLAUDE.md`).
- A change to a screen you meant, or a new screen, fails the run: record the run's `screens/` as a new set
  under `references/ios/<sha>/` on the `screenshots` branch, `<sha>` from `commit.txt`, put that `<sha>` in
  `references.txt` in the same PR, and run Screens again. The screenshots branch's `CLAUDE.md` says how.
- That next run boots no simulator when its commit differs from `<sha>` in `references.txt` alone, so push that
  line as a commit of its own on top of `<sha>`: the screens are `<sha>`'s, and `plan`
  (`../tools/screens-plan.ts`) has `compare` take the pictures of the newest Screens run on `<sha>` whose two
  jobs both passed. A screen that differs still fails it. Its `commit.txt` names `<sha>`. Anything else is the
  two jobs as ever, and the run's summary says why: another file differs, as after a merge of `main`, no such
  run, or pictures GitHub has deleted, after 90 days. So is the next run on a commit whose reused pictures
  differed: take the label off and put it back.
- References are recorded only from a Screens run, never another machine: the runner draws them. When
  GitHub changes the runner's image and every screen differs by a little, a run on a PR that changes
  nothing else records a fresh set first.
- The tolerance (`TOLERANCE` in `../tools/compare/compare.ts`) starts small, to be tuned on real runs.

### Devices

The iOS Devices workflow (`../.github/workflows/ios-devices.yml`) runs `UITests/`, light only, on the newest iOS
(27.2) on two simulators: the smallest iPhone it runs on, and an iPad, where the iPhone-only boppin app runs in
compatibility mode. Each builds on its own `xcode-27` runner. It compares nothing: references are Screens's
iPhone 17's.

- No test runs the boppin app on iOS 26, the oldest iOS it takes: the owner's decision of 8 Dec 2026. The
  compiler still refuses an API newer than iOS 26 without an `#available` check; how iOS 26 draws a screen
  is untested.
- It runs every night on `main`, half an hour after Screens's nightly jobs, and no PR waits for it. A failed
  nightly run is read like any other (`gh run list --workflow ios-devices.yml --event schedule`), and fixed
  in a PR of its own.
- To see a PR on a small phone and an iPad before it merges, put the `devices` label on it (`gh pr edit <n>
  --add-label devices`; to run it again on a later commit, take the label off and put it back), or start it by
  hand from the Actions tab. It takes about 20 minutes, and two of the 5 macOS jobs the account runs at a time,
  so beside a Screens run its jobs may wait for a runner.
- The iOS release calls it before every upload (#121), with the commit it archives as `sha`: a failure in it
  stops the release.
- Each device saves `ios-devices-screens-<small-iphone|ipad>` to the run: `screens/`, `stand-in.log`,
  `Devices.xcresult` and `commit.txt`. Download them all with
  `gh run download <run-id> -p 'ios-devices-screens-*' -D <folder>`, look at every screen for what is cut
  off, overlaps or doesn't fit, and link the ones the PR should show from the `screenshots` branch, as for
  Screens.

### Live test

The iOS live test workflow (`../.github/workflows/ios-live.yml`) proves app → boppin.de → app for real
(`UITests/LiveTests.swift`): Safari shares Deezer's page for "Blade Runner Blues" by Vangelis to the Share
entry, boppin.de makes the short link, the test copies it with the Second share sheet's Copy and reads it back
from Safari's address field (the sheet shows only its host), opens it as a Claimed link, and sees the song's Bop page.
It needs no secret.

- The app is a Screens run's build talking to boppin.de (`BOPPIN_API_BASE`), so it starts past the first-open
  slides with no Saved music app. `LiveTests` runs only with `TEST_RUNNER_LIVE=YES`, which the workflow alone
  passes; Screens and Devices skip it. The workflow fails unless the result bundle shows that one test ran and
  passed, so a skip can't pass the gate.
- It runs on a PR that changes it, by hand, and from the iOS release before every upload (#121), which calls
  it with the commit it archives as `sha`: its failure stops the release. Its `base` input points the app at
  another address, to see it fail.
- The run saves `ios-live` to itself: `screens/` (each step's screen), `Live.xcresult`, `summary.json`,
  `live.log` and `commit.txt`. `gh run download <run-id> -n ios-live -D <folder>`.

mise knows this folder only from `[monorepo.projects."custom:ios"]` in the root `mise.toml`: a library
the iOS boppin app starts reading goes in its `depends_add`, so a change to that library builds it.

Paths in this folder's code, comments and docs are relative to `ios/`. The repo's rules are in the
root `CLAUDE.md`.
