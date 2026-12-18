# Tooling

## Running tasks

- If `node` or `pnpm` isn't on PATH, run `mise install`, then prefix commands with `mise x --`.
- Every folder has its own tasks: `mise tasks --all` lists them. `mise run //worker:check` works from anywhere. Inside a folder, a bare name means that folder's task and `//:<task>` a root one.
- `mise run check` leaves out the page checks. After changing `website/src/`, `website/checks/` or a library the website imports, also run `mise run page-checks`.
- `ios/` and `android/` build and test only on GitHub's runners.

## Adding a Node folder

- `mise.toml`: add it to `config_roots` and its `check` to the root `check` task.
- `pnpm-workspace.yaml`: add it to `packages`.
- `tsconfig.json`: extend `tsconfig.base.json` and state only what differs.
- `.github/workflows/deploy.yml`: add it to `DEPLOYED_PROJECTS` if boppin.de ships it on its own.

A script that writes a file into a Node folder adds that file to `ignorePatterns` in `.oxfmtrc.jsonc`.

## What a change starts

- Checks and deploy run for the projects mise finds affected. To see them: `mise run --affected --affected-explain --affected-base origin/main --dry-run '//...:check'`.
- The boppin apps' workflows start by path: `bash .github/app-affected.sh ios origin/main HEAD` prints the answer and the files that decided. When an app's tests or workflows start reading a file outside its folder, add it to the list there.
- A change that is only Markdown starts nothing, except in `website/public/` or a folder of `ios/` or `android/`, where it ships.
