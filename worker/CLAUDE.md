## The Worker

The Cloudflare Worker that serves boppin.de: `src/`, its tests in `test/` (vitest in the Workers runtime, answering from the recorded responses in `test/fixtures/`), D1 migrations in `migrations/`, and `wrangler.jsonc`. boppin.de's pages and static files are the website's (`../website/`): the Worker imports the pages as `@boppin/website`, and `wrangler.jsonc` serves `../website/public/`.

Paths in this folder's code, comments and docs are relative to `worker/`.

Here, `mise run check` runs the Worker's typecheck, lint and tests. wrangler and the `pnpm run` scripts (`dev`, `migrate:local`, `migrate:remote`, `deploy`) run from this folder. The repo's rules are in the root `CLAUDE.md`.

No test waits out one of boppin.de's own gaps or timeouts: the tests' lines keep a tenth of each real finder's gap, so a test measures a line's spacing against `lineGapMs` (`test/lines.ts`), and a wait such as a paste's 3 s for its ISRC sources is handed in shorter (`isrcWaitMs`).
