# iOS app

Loaded when an agent works in `ios/`; the root `CLAUDE.md` still applies.

- Nothing here builds on the Linux machine. Build runs on a PR that touches `ios/` or `api-answers/`; Screens is started on a branch.
- `Boppin.xcodeproj/project.xcproj` is Xcode's JSON format. Keep it in the canonical form `xcprojformatter` writes.
- Versions and the bundle ID are in `Config/*.xcconfig`, never in the project file.
- Code the app and the share extension share is in `BoppinKit/`.
