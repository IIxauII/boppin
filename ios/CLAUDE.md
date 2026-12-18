## The iOS boppin app

- Builds and tests only on GitHub's runners: iOS Build is a required check on every PR, and `mise run check` builds nothing here.
- Before pushing Swift, format and lint it with swift-format, or iOS Build fails.
- Put the `screens` label on a PR's last commit before it is ready, once the required checks are green.
- Read `../docs/ios.md` before using a label (`screens`, `screens-nightly`, `devices`), running swift-format, recording references, reading a run or prototyping on a Mac.
- No third-party dependency.
- `Boppin.xcodeproj/project.xcproj` is written by hand. A file added to `App/` needs no edit there, and a build setting goes in `Config/*.xcconfig`.
- Never edit a file a script writes. Most say so at their head. These can't:
  - `Localizable.xcstrings` and `fastlane/metadata/`: `mise run //libs/texts:generate`
  - `MusicApps/` in the asset catalog: `mise run //libs/catalog:marks`
  - `PaperGrain.imageset`: `mise run //libs/look:write`
  - `AppIcon.png`: `mise run //tools:icons`
- `wordmark.svg` is a copy of `LOGO` in `../website/src/layout.ts`, and `faders.svg` of `FADERS` in `../website/src/landing.ts`, with `currentColor` as black. Change both together.
- What a screen or a share sheet entry does lives in `BoppinKit/`, where unit tests reach it. `App/` holds only views, and `Share/`, `ShareLink/` and `Open/` only entry points.
- No share sheet entry writes the clipboard: copying is the Second share sheet's own Copy.
- No setting turns a Claimed link off: iOS's own long-press on a link does.
- Text takes its font from `scaledFont`, and text that steps back is `.muted`, never `.secondary`.
- A screen that reads the API, or draws something that moves on its own, reads `BuildSettings`, so a Screens run holds it still.
- UI tests (`UITests/`):
  - A new screen gets a `capture` in `ScreensTests.swift`, whose head says what a test must do.
  - What more than one test does is an `extension XCTestCase` in a file of its own.
  - No test counts on what another left on the simulator.
  - While something moves, sleep until it ends and ask the app nothing: a question can hold the app still for many seconds. A screenshot is no question.

Paths in this folder's code, comments and docs are relative to `ios/`.
