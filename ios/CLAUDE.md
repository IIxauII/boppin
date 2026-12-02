## The iOS boppin app

SwiftUI, iOS 26 and up, Swift 6 language mode, no third-party dependency. iPhone only; on an iPad it
runs in compatibility mode.

- `Boppin.xcodeproj/project.xcproj`: the project, in Xcode 27.2's JSON format, written by hand.
  Its folders are buildable folders: a file added to `App/` is in the boppin app with no project edit.
- `Config/*.xcconfig`: the build settings, the bundle ID and the version numbers. A setting goes
  here, not in the project file, so no release step edits it; the project keeps only each target's
  `Info.plist` path, product name and a reference to the bundle ID.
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
- `package.json` and `release.config.mjs`: no Node project; they tell the iOS release workflow
  (`../.github/workflows/ios-release.yml`) the boppin app's folder, its tags and its version rules.

Nothing native runs on the Linux machine: no Xcode, no Swift, no simulator. The iOS Build workflow
(`../.github/workflows/ios-build.yml`) builds and checks the boppin app on GitHub's runners, on every
PR: it runs `swift test` in `BoppinKit/` on the runner's macOS and builds the boppin app with Xcode
27.2 for the simulator. It skips that work when `mise run --affected` finds the iOS boppin app
unaffected, and its last job, "iOS Build", is a required check on `main`. Read a failure in the run's
log (`gh run view <id> --log-failed`). `mise run check` builds nothing here.

mise knows this folder only from `[monorepo.projects."custom:ios"]` in the root `mise.toml`: a library
the iOS boppin app starts reading goes in its `depends_add`, so a change to that library builds it.

Paths in this folder's code, comments and docs are relative to `ios/`. The repo's rules are in the
root `CLAUDE.md`.
