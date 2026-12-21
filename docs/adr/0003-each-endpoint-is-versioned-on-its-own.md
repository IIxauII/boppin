# 3. Each endpoint is versioned on its own

Decided 2026-12-02 in #51 (the spec for the API the boppin apps call), on the prototype in #18;
first built in #68.

## Context

The boppin apps call the Worker for JSON. An installed boppin app keeps calling what it was built
against, sometimes for years, and nobody updates it for us. A change to an answer that a boppin
app reads can break it without any test noticing, because the Worker's tests don't run the boppin apps.

## Decision

- **An app endpoint lives at `/api/v<N>/<endpoint>`**, and `N` counts that one endpoint's
  versions, not the API's. `GET /api/v1/music-apps` can reach `v2` while `/api/v1/bops` stays at
  `v1`. Paths and fields use the glossary's words.
- **boppin.de calls the boppin apps' endpoints and has none of its own** (#516). It moves to a new
  version in the PR that adds it, and the old version stays for installed boppin apps. No address is kept
  only for a page left open across a deploy, as a reload fixes it. Page addresses (`/`, `/s/<id>`) are
  pages, not endpoints.
- **Adding a field needs no new version.** The boppin apps pass unknown fields by.
- **Removing a field, or changing what one means, needs a new version**, even when every test is
  green: the tests don't run installed boppin apps.
- **A PR that adds a `v2` leaves `v1` and its saved answers in place**, and opens one issue per
  boppin app to move to `v2`.
- **An old version is ended case by case**, after reading who still calls it in the request logs.
  There is no fixed period. Every address under an ended version answers `410` with the Refusal
  code `appTooOld` ("Update boppin"; named `app_too_old` in #51, and camelCase as every Refusal code
  since #70). The ended versions are listed in `ENDED_VERSIONS` (`worker/src/app-endpoints.ts`).
- **The Worker's tests save each answer** under `libs/<subject>/answers/saved/v<N>/` and fail when
  one differs, so a changed answer shows up as a diff in the PR. Within a version, a saved answer
  may only gain fields. `libs/CLAUDE.md` says how to rewrite them on purpose.

## Rejected

- **One version number for the whole API** (`/api/v2/…` for everything): a change to one
  endpoint would force a new version of every other, and the boppin apps would have to move all at
  once.
- **Answers of the browser's own** (a redirect target, HTML rows, texts in the browser's language), as
  boppin.de had until #516: each thing a paste, a Song search or a Live link can say was written and tested
  twice in the Worker.

## What it costs

- Two versions of an endpoint run side by side until the old one is ended, each with its tests and
  saved answers.
