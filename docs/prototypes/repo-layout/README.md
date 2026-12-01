# Repo layout prototype

Throwaway prototype for #17 (map: #2). Never merged: the decision is in #17's resolution comment.
This page shows the tree that was decided. The branch's own files are the first proposal (Worker at the root), and
`what-runs.mjs` reads those. Android is stub files only and was never built.

## The tree

```
/                      package.json pnpm-workspace.yaml pnpm-lock.yaml mise.toml mise.lock
                       CLAUDE.md, GLOSSARY.md, docs/adr/ for the whole repo
├─ worker/             CLAUDE.md  mise.toml  package.json  wrangler.jsonc  src/  test/  migrations/
├─ website/            CLAUDE.md  mise.toml  package.json  src/  test/  public/  checks/
├─ libs/
│  ├─ catalog/           the Apps, their order, their marks, the script that writes the marks for the apps; answers/
│  ├─ bop/               Bop, links, live links, share IDs (depends on catalog); answers/
│  └─ paste/             link and ISRC patterns, refusals, Suggestions; answers/
├─ ios/                CLAUDE.md  Boppin.xcodeproj/  Config/  App/  Share/  BoppinKit/  UITests/  fastlane/  references.txt
├─ android/            CLAUDE.md  settings.gradle.kts  gradle/  app/  fastlane/  references.txt
├─ tools/              compare/  listing/ (images.txt)
├─ scripts/            worker-is-current.sh
└─ .github/workflows/  deploy  live-checks  ios-build  ios-screens  android-build  android-screens
```

Each `answers/` holds that subject's example API answers: `saved/` (written by the Worker's tests) and `by-hand/`.

## The `screenshots` branch

```
screenshots/<sha>/...             as today: pictures for PRs, .webp; an app's are named ios-... or android-...
references/<app>/<sha>/           what Screens compares with, .png
listing/<sha>/<store>/<locale>/   store images, .png or .jpg
```

`<sha>/` folders are added, never changed, on all three. Links already posted stay valid.

## What runs

By the decided lists, not read from a workflow file.

| Changed path | Deploy (on merge) | iOS Build (on PR) | Android Build (on PR) |
| --- | --- | --- | --- |
| `worker/`, `website/` | yes |  |  |
| `libs/*/` without `answers/` | yes |  |  |
| `libs/*/answers/` | yes | yes | yes |
| root Node and mise files | yes |  |  |
| `ios/` without `ios/fastlane/` |  | yes |  |
| `android/` without `android/fastlane/` |  |  | yes |
| `ios/fastlane/`, `android/fastlane/` |  |  |  |
| `tools/`, `docs/`, `GLOSSARY.md`, other root docs |  |  |  |
| `.github/workflows/deploy.yml` | yes |  |  |
| `.github/workflows/ios-build.yml` |  | yes |  |
| `.github/workflows/android-build.yml` |  |  | yes |
