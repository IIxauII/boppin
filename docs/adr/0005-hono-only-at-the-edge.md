# 5. Hono routes boppin.de and its endpoints, and boppin's logic knows nothing of it

Decided 2026-12-18 in #480, #482, #485, #487 and #503, for #505 (boppin.de and its Worker on Hono 5); first built
in #518.

## Context

boppin.de's addresses were matched by a handwritten router, and its pages are written with a homemade `html`
function. Both work, and both are ours alone to keep. The boppin apps and boppin.de share one set of endpoints
since #516, so one router can serve them all.

A framework can also spread: once a look, a bop or a page's rule takes Hono's context, it can't be tested without a
request or moved to another framework.

## Decision

- **Hono 5 routes every address**, in the Worker's `web/` and nowhere else: `pages/` and `api/` with one file per
  subject, reading the request, and the router. The entry file reaches it through `web/`. A lint rule keeps it out of
  the Worker's other folders, and the libraries don't declare it.
- **A handler stands in its route file**. It reads the request, calls boppin's logic with plain values and builds
  the answer. No function outside `web/` and the entry file takes a `Request`, except on the Live links socket's way
  to the Bop's object, which needs the whole request.
- **Each request is read once**, into the reader's language, country, Saved music app, phone, and whether it is a
  Preview bot.
- **Pages and endpoints are mounted apart**, as they fail differently: a message page, or a Refusal as JSON.
- **No middleware changes headers.** It would turn the socket's 101 into a 500.
- **Hono's JSX is used only in the website's pages and components, on the server.** A page returns data, and a renderer
  of our own, a plain function in the website, picks HTML or Markdown and sets the headers. `hono/jsx` is imported for
  its types only: as a value it adds 11.6 KB gzipped to the Worker.

Five things the handwritten router did are not Hono's defaults, and `worker/test/router-guards.test.ts` holds them:

| Kept | How |
|---|---|
| The two reads of a bop refuse HEAD, so a link checker can't start a Re-check | each endpoint checks its method itself, as Hono runs a `get` for a HEAD too |
| A wrong method gets 405 with `Allow` | the same check, and the pages' closing route. Hono's own middleware leaves an unknown address at 404, where boppin.de answers 405 |
| `/s/<id>/` answers like `/s/<id>` | a route of its own, as Hono ignores `strict: false` on a mounted app |
| An unknown address under `/api/` gets a Refusal | a closing route, as Hono ignores `notFound` on a mounted app |
| A body is read up to a cap | the capped read, not `c.req.json()` |

A sixth: an address is matched as it is written. Hono decodes it first, which would make `/s/%41b3dE9xZ` a second
address of a bop.

## Rejected

- **Astro**: it wants to own the Worker's entry file, and its CSP uses hashes in a meta tag, not a nonce in a header.
- **Angular, React, Next, SvelteKit and Qwik**: a client runtime these pages don't need.
- **One file per subject with its page and its endpoints together**, as Hono's docs show: the two answer a failure
  differently.
- **Hono's JSX in the browser**: one row of the Suggestions took 8.6 KB gzipped with it, against 1.4 KB by plain DOM
  calls (#482).
- **Hono's typed browser client**: 2.2 KB gzipped, and the website would depend on the Worker's types. The schemas of
  [ADR 0004](0004-one-strict-schema-per-answer.md) are shared instead.
- **`jsxRenderer`**: it knows only HTML, so each route would pick Markdown itself, and the warm-up can't use it.
- **`defineHandler()`**: experimental in Hono 5, and its answer to bad input is no Refusal, so the boppin apps
  couldn't read it.

## What it costs

- A dependency on every request's way.
