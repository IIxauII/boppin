## The website

boppin.de's pages: `src/` holds the pages, their browser-side scripts (strings the pages inline), and the Saved music app rules that pick what a page shows; `public/` the static files; `checks/` the page checks; `test/` the pages' tests, run by vitest under Node. It is no Worker of its own: the Worker imports it as `@boppin/website` (`src/index.ts` names what it may use), and the icon script (`tools/icons.ts`) the wordmark alone as `@boppin/website/wordmark`, serves `public/`, and ships it in the same deploy.

It imports only the libraries its `package.json` declares, never `../worker/`.

Paths in this folder's code, comments and docs are relative to `website/`.

`src/look.ts`, boppin.de's colours, measures and times, is written by libs/look's script (`mise run //libs/look:write`): change the look in `libs/look/`, never in that file. The styles and scripts read their values from it.

Here, `mise run check` runs the website's typecheck, lint and tests, and `mise run page-checks` the page checks: Playwright Test (`checks/*.checks.ts`) on the real pages and their scripts in Chromium (installed once with `mise run //:browsers`). `mise run page-checks -- -g "<words of a check's name>"` runs one check alone. A failed check leaves a screenshot and a trace in `checks/results/`. The repo's rules are in the root `CLAUDE.md`.
