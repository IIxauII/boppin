## The iOS boppin app

SwiftUI, iOS 26 and up, Swift 6 language mode, no third-party dependency. iPhone only; on an iPad it
runs in compatibility mode.

- `Boppin.xcodeproj/project.xcproj`: the project, in Xcode 27.2's JSON format, written by hand.
  Its folders are buildable folders: a file added to `App/` is in the app with no project edit.
- `Config/*.xcconfig`: every build setting, the bundle ID and the version numbers. A setting goes
  here, never in the project file, so no release step edits it.
- `App/`: the app, its `Info.plist`, privacy manifest (`PrivacyInfo.xcprivacy`) and asset catalog.
  The wordmark is boppin.de's (`website/src/layout.ts`), copied as an SVG.
- `BoppinKit/`: a local Swift package for what the app and the Share entry share, with its unit tests.

Nothing native runs on the Linux machine: no Xcode, no Swift, no simulator. The iOS Build workflow
(`.github/workflows/ios-build.yml`) builds and checks it on GitHub's runners, on every PR: it runs
`swift test` in `BoppinKit/` on the runner's macOS and builds the app with Xcode 27.2 for the
simulator. It skips that work when `mise run --affected` finds the app unaffected, and its last job,
"iOS Build", is a required check on `main`. Read a failure in the run's log
(`gh run view <id> --log-failed`). `mise run check` builds nothing here.

mise knows this folder only from `[monorepo.projects."custom:ios"]` in the root `mise.toml`: a library the
app starts reading goes in its `depends_add`, so a change to that library builds the app.

Paths above are relative to `ios/`, except those outside it, given from the repo root. The repo's
rules are in the root `CLAUDE.md`.
