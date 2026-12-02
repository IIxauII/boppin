# Develop and deploy

## Develop

Needs Node 22.12 or newer (not 23). [mise](https://mise.jdx.dev) installs the pinned version from `mise.toml`:

```sh
mise install            # Node from mise.toml
mise run install        # npm ci
npm run migrate:local   # create the local D1 index tables
npm run dev             # http://localhost:8787
mise run check          # typecheck, then test: the gate before a PR
```

Without mise, run `npm ci` in place of the first two lines and `npm run typecheck && npm test`
in place of the last. With mise but no shell activation, prefix the `npm` lines with `mise x --`.

Tests run in the Workers runtime and never touch the network: they answer from recorded
responses in `test/fixtures/`, whose README says where and how each was recorded.

The pages' browser-side scripts (share page and landing page) are covered by
`mise run page-checks`, which runs the real pages in Chromium. It isn't part of
`mise run check`: run it after a change to what the pages show or run. Install Chromium once
with `mise run browsers` (asks for sudo).

## Deploy

Merging to `main` deploys: the deploy workflow runs the checks and page checks, applies new D1
migrations, then deploys the Worker. To redeploy `main` without a merge: `gh workflow run deploy.yml`.

The workflow's Cloudflare credentials are secrets in the `production` environment, which only
`main` can use.

A finder, source app or ISRC source missing a Worker secret it needs is switched off.

## Check the live site

Run from the commit that is live: the checks expect one button per App in this checkout's
`src/apps/catalog.ts`.

```sh
python3 scripts/live-checks.py https://boppin.de '<spotify link>' '<apple music link>' '<deezer link>'
mise run browser-checks https://boppin.de '<song link>' out/screenshots
```

Or from a GitHub runner:

```sh
gh workflow run live-checks.yml -f spotify='…' -f apple='…' -f deezer='…' -f browser_link='…'
```

## More

- Screenshots: on the [`screenshots` branch](https://github.com/IIxauII/boppin/tree/screenshots/screenshots), one folder per
  commit. Its `CLAUDE.md` says how to add and link more.
