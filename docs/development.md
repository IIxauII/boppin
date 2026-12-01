# Develop and deploy

## Develop

Needs Node 22.12 or newer (not 23). [mise](https://mise.jdx.dev) installs the pinned version from `mise.toml`:

```sh
mise install            # Node from mise.toml
mise run install        # npm ci
```

Without mise, use Node 22.12+ (not 23) and run `npm install`. Then:

```sh
npm run migrate:local   # create the local D1 index tables
npm run dev             # http://localhost:8787
npm test                # vitest in the Workers runtime, no network
npm run typecheck       # generates binding types, then tsc
```

Without mise shell activation, prefix these with `mise x --`. `mise run check` runs typecheck,
then test: the gate before a PR.

Tests never touch the network: adapters take a `fetch` function, and tests pass one that
answers from `test/fixtures/`. A line's object takes one too, but the runtime builds it, so the
tests' main module (`test/worker.ts`) exports a `Line` that hands it the tests' fetcher, lists and
secrets (`test/lines.ts`); its fetcher refuses an address no recorded answer covers. To re-record a fixture, fetch the URL named in the test with
`curl -A 'boppin/1.0 (+https://boppin.de)'` and save the response over the file. Page
fixtures are cut down to what the adapter reads; `test/fixtures/README.md` says how.

The pages' scripts need a browser, which the Workers test pool doesn't have: on the share page
swapping in found links, Auto-open, catching up after the background, the offer to save an App
and showing Copy and Share; on the landing page the paste box, its suggestions, its clear button,
the "Bop this link" row, "bopping" while a paste converts, a refused paste's message and landing
on the share page as the Maker; on both, copying the short link, sharing it and the record.
`mise run page-checks` renders the real pages and runs them in Chromium, with Playwright standing
in for the socket, `/s/<id>/links`, `/api/paste`, `/api/suggest` and every address outside the
site. It needs Chromium, installed once with `mise run browsers` (see below), and isn't part of
`mise run check`: run it by hand after a change to what the pages show or run. The deploy workflow
runs it before every deploy.

## Deploy

Merging to `main` deploys. `.github/workflows/deploy.yml` runs `mise run check` and the page checks, applies new D1
migrations, then runs `wrangler deploy`, one deploy at a time. A run whose commit is no longer the
tip of `main` skips the deploy, so re-running an old run can't roll back past a migration. The
run's summary says so, and a "Re-run failed jobs" on such a run fails instead. To redeploy `main`
without a merge, or when the tip's own run didn't deploy: `gh workflow run deploy.yml`.

The workflow's secrets live in the `production` environment (Settings > Environments), limited to the
branch `main` and with no required reviewer, so a merge deploys without a click. Make it before a run
uses it: GitHub creates a missing environment with no limits. Keep no repo secrets of the same names:
a workflow on any branch can use those, and they stand in for a missing environment secret. The two
secrets:

- `CLOUDFLARE_API_TOKEN`: an API token from the "Edit Cloudflare Workers" template, limited
  to this account and the `boppin.de` zone, plus **Account > D1 > Edit** for the migrations. If
  `wrangler deploy` fails with an authorization error on the custom domains, add **Zone > DNS >
  Edit** and **Zone > SSL and Certificates > Edit** for `boppin.de`. Cloudflare's docs don't say
  which ones custom domains need.
- `CLOUDFLARE_ACCOUNT_ID`: the account ID, from the Cloudflare dashboard. A secret and not a variable
  because the run logs are public and GitHub masks only secrets. Without it,
  wrangler has to work out the account from the token, and fails in CI if it sees more than one.

```sh
gh secret set CLOUDFLARE_API_TOKEN --env production
gh secret set CLOUDFLARE_ACCOUNT_ID --env production
```

To deploy by hand from a machine where `wrangler login` has run:

```sh
npm run migrate:remote  # apply new migrations to the production D1 database
npm run deploy          # wrangler deploy: the boppin.de custom domains (workers.dev is off)
```

`wrangler.jsonc` holds the D1 ID, the Durable Object classes (the bops' and the lines') and their migrations, the two custom
domains (`boppin.de` and `www.boppin.de`) and the Worker's binding to its own `LookSteps`
entrypoint. The Worker's secrets are set with `wrangler secret put`; a finder whose secrets
aren't set is switched off. Today they are `TIDAL_CLIENT_ID` and `TIDAL_CLIENT_SECRET`, for the
Tidal finder, and `YOUTUBE_API_KEY`, for the YouTube Music finder and source app: a Google Cloud
API key with the YouTube Data API v3 enabled. `YOUTUBE_INNERTUBE` set to `on` turns on the
YouTube Music finder's InnerTube fallback; `wrangler secret delete YOUTUBE_INNERTUBE` turns it
off, without a deploy.

The zone also has three TXT records, created by hand and not managed by Wrangler, that say the
domain sends no mail: SPF `v=spf1 -all` on `boppin.de`, DMARC `p=reject` on `_dmarc`, and an
empty DKIM key on `*._domainkey`.

## Check the live site

`scripts/live-checks.py` runs the six launch checks with `curl`; `scripts/live-browser.mjs`
pastes a link in a real browser and takes the screenshots. Both expect a share page to have one
button for each App in `src/apps/catalog.ts`, read from the checkout they run in, so run them
from the commit that is live. The `Live checks` workflow runs both from a GitHub runner:

```sh
python3 scripts/live-checks.py https://boppin.de '<spotify link>' '<apple music link>' '<deezer link>'
gh workflow run live-checks.yml -f spotify='…' -f apple='…' -f deezer='…' -f browser_link='…'
```

Playwright is a dev dependency, so `mise run install` brings the version the lockfile records. The
browser it drives is installed once per machine with `mise run browsers`, which apt-installs
Chromium's system libraries and fonts and so asks for sudo. Then run the browser checks locally:

```sh
mise run browser-checks https://boppin.de '<song link>' out/screenshots
```

## More

- Screenshots: on the [`screenshots` branch](https://github.com/IIxauII/boppin/tree/screenshots/screenshots), one folder per
  commit. Its `CLAUDE.md` says how to add and link more.
