## Agent skills

### Issue tracker

Issues are tracked in this repo's GitHub Issues (via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Screenshots

Screenshots never go on `main`. They live on the orphan `screenshots` branch, one folder per commit
(`screenshots/<commit sha>/`), and PRs and docs link them from there. That branch's `CLAUDE.md`
says how to add files without checking it out, and how to link them:
`git show origin/screenshots:CLAUDE.md`.

### DRY

Always follow DRY principles.

### Rule cases

`libs/<subject>/cases/` pins rules that the Worker, boppin.de and the boppin apps share. Each case names the builds
that follow it in `builds` (`worker`, `website`, `ios`, `android`), and each build's tests run every case that names
it, in every file. A PR that changes a case also changes every existing build that follows the rule, so that build's
tests pass on the new case in the same PR, and drift never reaches `main`. A rule is stated once: in a case, in the
look (`libs/look/`), or in a file a script writes into each build, never again by hand in a build.

Beside each subject's cases, `libs/<subject>/scenarios.json` lists its scenarios: the builds that have each one, and
the test that covers it in each (`<path>#<words of the test's name>`), or a gap and why. `mise run check` fails
(`tools/scenarios.ts`) on a case a build follows that no scenario of that build runs, on a test that isn't there, and
on a build with neither a test nor a gap. A PR that adds a rule or a test adds its line there.

### Saved answers

The Worker's endpoints for the boppin apps are each versioned on their own (`/api/v<N>/<endpoint>`,
`docs/adr/0003-each-endpoint-is-versioned-on-its-own.md`). What they answer is kept beside its subject, in
`libs/<subject>/answers/`, for the website's and the boppin apps' tests to read:

- `saved/v<N>/`: written by the Worker's tests (`expectSavedAnswer` and `expectSavedMessage` in
  `worker/test/saved-answers.ts`). Each file holds `request`, `country` when the answer depends on it,
  `status` and `body`; one message on a socket holds `request` and `message` instead. A test fails with
  the difference when an answer no longer matches its file, inside `mise run check`. To rewrite them on
  purpose, run `mise run //worker:test -- -u` and commit the changed files. Never edit one by hand.
- `by-hand/v<N>/`: answers for states the Worker's tests can't produce on demand, such as an unknown music app
  or an ended version. They have the same form plus a first field, `"byHand"`, saying why it can't be had on
  demand. Nothing compares them; a boppin app's test reads them as it reads saved ones, and the stand-in
  server (`tools/stand-in/`) serves one to a UI test's paste that names it, never in place of a missing answer.
  A GET has no body to name one, so a hand-written GET answers its own address when no saved answer has it,
  such as a bop read under a share ID of its own. One with `"holdSeconds"` is held that long first, for a state
  that needs a slow answer; one with `"dropsConnection": true` is never answered, the connection closed.

Within a version, an answer may only gain fields. A change that removes a field or changes its meaning is a
new version: add `v<N+1>` beside the old one, keep the old one and its saved answers, and open one issue per
boppin app.

### Comments

No comment by default: the code says what it does. Comment only the why it can't say: an approach picked over the obvious alternative, a constraint or business rule that forces it, a gotcha, or what a module connects to at its edges.

### CLAUDE.md files

A `CLAUDE.md` holds only what a session can't read from the files: where a folder is built and checked, a rule or decision no file states, a gotcha. What a file holds goes in that file's own comments. It is written for anyone's checkout: it says where something runs, such as GitHub's runners, never what one developer's machine lacks.

### Folders

- `worker/`: the Worker, its tests, recorded responses, migrations and `wrangler.jsonc`. Read `worker/CLAUDE.md` before working there.
- `website/`: boppin.de's pages, their browser-side scripts, the Saved music app rules that pick what a page shows, `public/`, the page checks and the pages' tests, imported by the Worker as `@boppin/website` and by the icon script for the wordmark. The Worker serves it, in the same deploy. Read `website/CLAUDE.md` before working there.
- `libs/catalog/`: the Catalog, the Worker's order of its music apps by country, and their marks, imported as `@boppin/catalog`; `mise run //libs/catalog:marks` writes the marks into the iOS and Android boppin apps.
- `libs/look/`: boppin's look, in `src/look/` and read as one from `src/look.ts`, and the numbers the rule cases pin, in `src/rules.ts`, which the libraries import as `@boppin/look/rules`; `mise run //libs/look:write` writes both into boppin.de and the boppin apps.
- `libs/bop/`: a bop and its links, the Live links a bop page is sent, share IDs and the boppin link addresses, imported as `@boppin/bop`; it builds on `@boppin/catalog` and `@boppin/look`, and `mise run //libs/bop:addresses` writes the addresses into boppin.de and the boppin apps.
- `libs/paste/`: reading a paste, imported as `@boppin/paste`: link and ISRC patterns, `anyCase` for a pattern in either case (no pattern takes `i` beside its `u`), how each source music app's links read (not how it is asked about a song: that is the Worker's), refusals as codes and values, and what the Suggestions share; it builds on `@boppin/bop`, `@boppin/catalog` and `@boppin/look`, and names each refusal code by its text in `@boppin/texts`.
- `ios/`: the iOS boppin app, built and checked only on GitHub's runners by the iOS Build workflow. Read `ios/CLAUDE.md` before working there.
- `android/`: the Android boppin app, built and tested only on GitHub's runners by the Android Build workflow, formatted anywhere (`mise run //android:format`), and Google Play's listing in `fastlane/metadata/android/`, which `libs/texts/generate.ts` writes. Read `android/CLAUDE.md` before working there.
- `tools/`: scripts that are no build of their own: the Site checks (`live-checks.py`, `live-browser/`), the deploy's smoke check, the PR title check, the icon script, the store listing images' tool (`listing/`), and for the boppin apps' Screens workflows the picture comparison (`compare/`), and for their UI test workflows the stand-in server that serves the saved answers (`stand-in/`), the Android boppin app's build for them (`android-debug-build.sh`) and the Android UI tests' second try of a failed test (`android-ui-tests.ts`), and the check of the scenario lists beside the rule cases (`scenarios.ts`).

A library under `libs/`, and the website, import nothing from another folder but the libraries their `package.json` declares: the website never imports `worker/`. Code becomes a library only when two builds use it: the rest stays in the build's folder.

### Tooling

Node, pnpm, actionlint and shellcheck come from the root `mise.toml`. If `node` or `pnpm` is not on PATH, run `mise install`, then prefix commands with `mise x --` (for example `mise x -- pnpm -C worker test`). Install every folder's dependencies with `mise run install`. pnpm workspaces link the folders: a folder imports only what its own `package.json` declares.

mise runs in monorepo mode: each folder has its own `mise.toml`, and its tasks run as `//<folder>:<task>` from anywhere (`mise run //worker:check` runs the Worker's checks alone). From inside a folder, a bare task name means that folder's task; write a root task as `//:<task>`.

The local gate before a PR is `mise run check` at the root: the format, every Node folder's `check` and `lint-workflows` (actionlint and shellcheck), nothing native. Each folder's `check` typechecks, lints and tests: the lint is oxlint's `correctness`, `suspicious` and `pedantic` categories, every rule an error, and the root `.oxlintrc.jsonc` holds the reason for each rule turned off and, in its overrides, those still to be turned on in some folders. `mise run //<folder>:coverage` (all of them: `mise run '//...:coverage'`) prints how much of each file the folder's tests ran; it is no part of the gate. A runner label actionlint doesn't know goes in `.github/actionlint.yaml`. A new Node folder adds its `check` to the root task's list in `mise.toml`, and its `tsconfig.json` extends the root `tsconfig.base.json`, stating only what differs. `mise run check` leaves out the page checks: after a change to `website/src/`, `website/checks/` or a library module the website imports, also run `mise run page-checks` (Playwright Test in Chromium, installed once with `mise run browsers`; `-- -g "<words of a check's name>"` runs one check alone). The Checks workflow runs both on a PR, and the deploy workflow again on the newest `main`, where a failing one stops the deploy.

`mise run format` formats every file oxfmt knows in the Node folders, at the root and in `.github/`: TypeScript, JavaScript, JSON, TOML and YAML. `mise run check` fails on a file it would change. The root `.oxfmtrc.jsonc` holds the options and what is left out: `ios/`, `android/`, every file a script or the Worker's tests write, the recorded responses, `website/public/`, the lockfiles and Markdown. A script that starts writing a file into a Node folder adds that file there.

A merge deploys only when `mise run --affected` finds a project boppin.de ships affected: `mise tasks graph` shows the projects and their dependencies, `DEPLOYED_PROJECTS` in `.github/workflows/deploy.yml` names the shipped ones, and a new one goes there. The Checks and deploy workflows ask through `.github/affected.sh`. A Markdown file affects nothing, even beside code (`[monorepo].affected_ignore` in the root `mise.toml`, so mise 2026.12.1 or newer): a change that is only Markdown starts no deploy, no iOS or Android build and no checks. Markdown in `website/public/` or in a folder of `ios/` or `android/` still affects its project, since it ships. To see what a change selects: `mise run --affected --affected-explain --affected-base origin/main --dry-run '//...:check'`.

Whether a boppin app's own workflows start (Build, Screens, Devices, and Android's Recordings) is not mise's to say but `.github/app-affected.sh`'s, by path: the app's folder, the saved answers and rule cases, what its Screens run runs from `tools/`, and its own workflow files and the actions they share (`.github/actions/`; the release workflows' are in `.github/release-actions/`). Its head says why; a file outside the app's folder that its tests or workflows start reading goes in its list. `bash .github/app-affected.sh ios origin/main HEAD` prints the answer and the files that decided. mise knows the apps' folders (`[monorepo.projects."custom:ios"]` and `"custom:android"` in the root `mise.toml`) so that a file in one selects no other project, and `android/` for its format tasks too.
