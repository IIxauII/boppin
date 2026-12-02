## The Worker

The Cloudflare Worker that serves boppin.de: `src/`, its tests in `test/` (vitest in the Workers runtime, answering from the recorded responses in `test/fixtures/`), D1 migrations in `migrations/`, static files in `public/`, and `wrangler.jsonc`. For now it also holds boppin.de's pages (`src/ui/`) and their page checks (`scripts/page-checks/`).

Paths in this folder's code, comments and docs are relative to `worker/`.

Here, `mise run check` runs the Worker's typecheck and tests, and `mise run page-checks` the page checks. wrangler and the `pnpm run` scripts (`dev`, `migrate:local`, `migrate:remote`, `deploy`) run from this folder. The repo's rules are in the root `CLAUDE.md`.
