## The iOS boppin app

- **Built and checked on GitHub's runners, on every PR.** The iOS Build workflow
  (`../.github/workflows/ios-build.yml`) runs `swift test` in `BoppinKit/` and builds the boppin app for the
  simulator when the PR affects the iOS boppin app (`../.github/app-affected.sh`); its last job, "iOS Build", is a
  required check on `main`. `mise run check` builds nothing here. Read a failure with
  `gh run view <id> --log-failed`.
- **Formatted and linted by swift-format**, the one that comes with Xcode, by `.swift-format`. iOS Build fails on a
  file it would change and on any lint finding. From the repo's root, `swift format --in-place --recursive ios`
  formats, and `swift format lint --strict --recursive ios` is the check, whose findings left after formatting are
  fixed by hand. Both run on Linux too, with the repo mounted in the `swift:6.4.4-noble` image, whose findings on
  the whole app were those of the Xcode in `ios-build.yml`: a new Xcode there needs a new image here. A file a
  script writes is left out by the `// swift-format-ignore-file` its script puts at its head.
- **No third-party dependency.**
- **The project file** (`Boppin.xcodeproj/project.xcproj`) is written by hand. Its folders are buildable
  folders: a file added to `App/` is in the boppin app with no project edit. A build setting goes in
  `Config/*.xcconfig`, never in the project file.
- **Written by a script, changed at its source, never here:** `Localizable.xcstrings`, `RefusalTexts.swift`,
  `fastlane/metadata/` and an action's `*.lproj/InfoPlist.strings`, its title (the texts files), the music
  apps' marks (the Catalog), the app icon (the record in `../website/public/favicon.svg`), `Look.swift` and the
  paper grain's `PaperGrain.imageset` (`mise run //libs/look:write`, from `../libs/look/`) and
  `BoppinLinkAddresses.swift` (`mise run //libs/bop:addresses`).
- The wordmark in the asset catalog is a copy of `LOGO` in `../website/src/layout.ts`: a change there is
  copied here.
- The faders in the asset catalog, the Settings button's drawing, are a copy of `FADERS` in
  `../website/src/landing.ts`: its paths and rects as they are, at the size of their 24 × 24 box, with
  `currentColor` written as black, which a template image ignores. A change there is copied here.
- **What the Share entry, Share boppin link, Open in boppin or a screen does lives in BoppinKit**, where unit
  tests reach it; `App/` holds the boppin app's views, `Share/` only the Share entry's entry point and
  `ShareLink/` only Share boppin link's, each a subclass of BoppinKit's `ShareCardController`, which shows the
  Share card and hands over to the Second share sheet. `Open/` holds only Open in boppin's open call, in a
  subclass of BoppinKit's `OpenInBoppinController`, which decides what iOS's answer leads to. None writes the
  clipboard: copying is the Second share sheet's own Copy.
- No setting turns a Claimed link off: iOS's own long-press on a link does.
- Text takes its font from BoppinKit's `scaledFont`, and text that steps back is `.muted`: the system's
  `.secondary` fails the audit's contrast check.
- **UI tests** (`UITests/`): a screen added to the boppin app gets a `capture` in `ScreensTests.swift`, whose
  head says what a test must do. What more than one test does is an `extension XCTestCase` in a file of its
  own. No test may count on what another left on the simulator. A screen that reads the API, or draws
  something that moves on its own, reads `BuildSettings` in BoppinKit, so a Screens run holds it still.
- **A UI test asks the app nothing while something moves**: on the runner a question about the screen held the
  app for up to 18 s, and what moved stood still meanwhile. A test that waits for motion only sleeps until it ends;
  a screenshot is no question.

### Screens

To see what the boppin app looks like, put the `screens` label on the PR (`gh pr edit <n> --add-label
screens`); to run it again on a later commit, take it off and put it back. The same label starts Android
Screens, and each workflow takes its app's screens only when the PR affects that app. The head of
`../.github/workflows/ios-screens.yml` says what the run does and compares.

A run holds one of the account's five Mac runners for some 20 minutes, and every PR's iOS Build waits for the
same five. So not after each push: put the label on when the required checks are green and there is something
to see, and once on the PR's last commit before it is ready. Let a run end before putting the label back, which
cancels it: of 121 Screens jobs in two days, 81 were cancelled for a later commit's.

- Its files: `gh run download <run-id> -n ios-screens -D <folder>`. Look at them, and link the ones the PR
  should show from the `screenshots` branch, whose `CLAUDE.md` says how
  (`git show origin/screenshots:CLAUDE.md`), and how to record a new set of references when a screen
  changed as you meant, or is new.
- After recording a set, push the new line of `references.txt` as a commit of its own on top of the commit
  the pictures are of: the next run then boots no simulator and compares that commit's pictures. When it
  takes its own pictures after all, the run's summary says why.
- When GitHub changes the runner's image and every screen differs by a little, record a fresh set in a PR
  that changes nothing else.
- A PR that changes how text grows, the Share entry, Share boppin link, Open in boppin or their Share card,
  "next time?" or Auto-open also gets the `screens-nightly` label: its screens are saved to the run and never
  compared, so look at them.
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

The iOS Live Test workflow (`../.github/workflows/ios-live.yml`) proves app → boppin.de → app for real, with
`UITests/LiveTests.swift`: its head says what it does and when it runs. Its files:
`gh run download <run-id> -n ios-live -D <folder>`. A failed nightly run
(`gh run list --workflow ios-live.yml --event schedule`) is fixed in a PR of its own.

### A prototype's workflow

A prototype that needs a Mac brings a workflow of its own, on its branch only. It shares the five Mac runners
with every PR's iOS Build, and in two days prototypes took 1,023 of 3,376 Mac minutes, 645 of them in runs that
failed. So:

- Its file is named `prototype-<what it tries>.yml`, and it starts on a push to its own branch alone.
- One job, on the newest iOS. A second iOS only when the question is about that iOS.
- `timeout-minutes: 20`, and a `concurrency` group for the branch with `cancel-in-progress: true`, so a push
  replaces the run before it.
- The commit that ends the prototype deletes the file from the branch. Its runs stay listed under Actions
  until the owner switches the workflow off there: the agents' token may not.

Paths in this folder's code, comments and docs are relative to `ios/`.
