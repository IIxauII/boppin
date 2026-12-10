## The iOS boppin app

- **Built and checked on GitHub's runners, on every PR.** The iOS Build workflow
  (`../.github/workflows/ios-build.yml`) runs `swift test` in `BoppinKit/` and builds the boppin app for the
  simulator when `mise run --affected` finds the iOS boppin app affected; its last job, "iOS Build", is a
  required check on `main`. `mise run check` builds nothing here. Read a failure with
  `gh run view <id> --log-failed`.
- **No third-party dependency.**
- **The project file** (`Boppin.xcodeproj/project.xcproj`) is written by hand. Its folders are buildable
  folders: a file added to `App/` is in the boppin app with no project edit. A build setting goes in
  `Config/*.xcconfig`, never in the project file.
- **Written by a script, changed at its source, never here:** `Localizable.xcstrings` and
  `fastlane/metadata/` (the texts files), the music apps' marks (the Catalog) and the app icon (the record in
  `../website/public/favicon.svg`). `../docs/development.md` names each script.
- The wordmark in the asset catalog is a copy of `LOGO` in `../website/src/layout.ts`: a change there is
  copied here.
- **What the Share entry or a screen does lives in BoppinKit**, where unit tests reach it; `App/` holds the
  boppin app's views, and `Share/` only the Share entry's entry point, a subclass of BoppinKit's
  `ShareCardController`, which shows the Share card and hands over to the Second share sheet. The Share entry
  never writes the clipboard: copying is the Second share sheet's own Copy.
- No setting turns a Claimed link off: iOS's own long-press on a link does.
- Text takes its font from BoppinKit's `scaledFont`, and text that steps back is `.muted`: the system's
  `.secondary` fails the audit's contrast check.
- **UI tests** (`UITests/`): a screen added to the boppin app gets a `capture` in `ScreensTests.swift`, whose
  head says what a test must do. What more than one test does is an `extension XCTestCase` in a file of its
  own. No test may count on what another left on the simulator. A screen that reads the API, or draws
  something that moves on its own, reads `BuildSettings` in BoppinKit, so a Screens run holds it still.
- Releases: "Release the iOS app" in `../docs/development.md`.

### Screens

To see what the boppin app looks like, put the `screens` label on the PR (`gh pr edit <n> --add-label
screens`); to run it again on a later commit, take it off and put it back. The same label starts Android
Screens, and each workflow takes its app's screens only when the PR affects that app. Run it when you want to see
something, and once on the PR's last commit before it is ready. The head of
`../.github/workflows/ios-screens.yml` says what the run does and compares.

- Its files: `gh run download <run-id> -n ios-screens -D <folder>`. Look at them, and link the ones the PR
  should show from the `screenshots` branch, whose `CLAUDE.md` says how
  (`git show origin/screenshots:CLAUDE.md`), and how to record a new set of references when a screen
  changed as you meant, or is new.
- After recording a set, push the new line of `references.txt` as a commit of its own on top of the commit
  the pictures are of: the next run then boots no simulator and compares that commit's pictures. When it
  takes its own pictures after all, the run's summary says why.
- When GitHub changes the runner's image and every screen differs by a little, record a fresh set in a PR
  that changes nothing else.
- A PR that changes how text grows, the Share entry or its Share card, "next time?" or Auto-open also gets the
  `screens-nightly` label: its screens are saved to the run and never compared, so look at them.
- A test named in a run's warning passed only on its second try: it often needs a fix, not the second run.
  Run `mise run //tools:ui-test-failures` before changing a test's wait, the second run or which tests a
  job runs.
- A failed nightly run is read like any other (`gh run list --workflow ios-screens.yml --event schedule`),
  and fixed in a PR of its own.

### Devices

To see a PR on the smallest iPhone and on an iPad before it merges, put the `devices` label on it, as with
`screens`. The head of `../.github/workflows/ios-devices.yml` says what the run does and when else it runs.

- Its files: `gh run download <run-id> -p 'ios-devices-screens-*' -D <folder>`. Look at every screen for
  what is cut off, overlaps or doesn't fit, and link the ones the PR should show, as for Screens.
- How iOS 26, the oldest iOS the boppin app takes, draws a screen is untested. The compiler still refuses an
  API newer than iOS 26 without an `#available` check.
- A failed nightly run (`gh run list --workflow ios-devices.yml --event schedule`) is fixed in a PR of its
  own.

### Live test

The iOS live test workflow (`../.github/workflows/ios-live.yml`) proves app → boppin.de → app for real, with
`UITests/LiveTests.swift`: its head says what it does and when it runs. Its files:
`gh run download <run-id> -n ios-live -D <folder>`.

Paths in this folder's code, comments and docs are relative to `ios/`.
