# Repo layout prototype

Throwaway prototype for #17 (map: #2). Never merged: the decision is in #17's resolution comment.
The tree is this branch. `node docs/prototypes/repo-layout/what-runs.mjs [path ...]` reads the workflow files and
prints what a change to a path starts. Android is stub files only and was never built.

## The tree (★ = new)

```
/                      the Worker, unmoved: src/ test/ public/ migrations/ package.json wrangler.jsonc mise.toml
                       CLAUDE.md, GLOSSARY.md, docs/adr/ for the whole repo
├─ api-answers/      ★ saved/ (written by the Worker's tests), by-hand/ (unknown App, "Update boppin", ...)
├─ ios/              ★ CLAUDE.md  Boppin.xcodeproj/project.xcproj  Config/*.xcconfig
│                      App/  Share/  BoppinKit/ (Swift package)  UITests/  fastlane/  references.txt
├─ android/          ★ CLAUDE.md  settings.gradle.kts  gradle/libs.versions.toml  app/  fastlane/  references.txt
├─ scripts/            page-checks/ ..., and ★ marks/  compare/  listing/ (images.txt), worker-is-current.sh
└─ .github/workflows/  deploy.yml (path filter, new tip check), live-checks.yml
                       ★ ios-build  ios-screens  android-build  android-screens
```

The three lines that name a commit on the `screenshots` branch: `ios/references.txt`, `android/references.txt`,
`scripts/listing/images.txt`.

## The `screenshots` branch

```
screenshots/<sha>/...     as today: pictures for PRs, .webp; an app's are named ios-... or android-...
references/<app>/<sha>/   what Screens compares with, .png
listing/<sha>/<store>/<locale>/   store images, .png or .jpg
```

`<sha>/` folders are added, never changed, on all three. Links already posted stay valid.

## What runs

`proto-ios.yml` is the runner experiment and is not part of the layout.

| Changed path | Worker deploy (on merge) | iOS Build (on PR) | Android Build (on PR) |
| --- | --- | --- | --- |
| `src/share-route.ts` | yes |  |  |
| `public/.well-known/assetlinks.json` | yes |  |  |
| `migrations/0003_x.sql` | yes |  |  |
| `package-lock.json` | yes |  |  |
| `a-new-file-at-the-root.ts` | yes |  |  |
| `ios/App/BoppinApp.swift` |  | yes |  |
| `ios/references.txt` |  | yes |  |
| `ios/fastlane/metadata/en-US/subtitle.txt` |  |  |  |
| `android/app/build.gradle.kts` |  |  | yes |
| `android/references.txt` |  |  | yes |
| `api-answers/saved/bop.json` | yes | yes | yes |
| `src/ui/app-icons.ts` | yes |  |  |
| `scripts/marks/write.mjs` | yes |  |  |
| `scripts/compare/compare.mjs` |  |  |  |
| `scripts/listing/images.txt` |  |  |  |
| `GLOSSARY.md` |  |  |  |
| `docs/adr/0003-x.md` |  |  |  |
| `.github/workflows/ios-build.yml` |  | yes |  |
| `.github/workflows/deploy.yml` | yes |  |  |
