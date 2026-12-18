# What a well-built Hono 5 app looks like at boppin's size

Research for #480 (What does a well-built Hono app look like at boppin's size?), part of the map in #479.
Read and measured on 2026-12-18 against Hono 5.0.3 and boppin at `3426288`. It decides nothing: the last
section lists what each later ticket can choose from, with a recommendation.

Every finding carries one label:

- **Documented**: a project's own docs or source say it.
- **Common practice**: real codebases do it, and no doc asks for it.
- **Measured**: run for this note. [How it was measured](#how-it-was-measured) says where.
- **Opinion**: a judgment made here, for boppin.

## The short version

1. Hono fits as a thin layer. boppin already has plain functions behind its router (`pasteAndOpen`, `bopAnswer`,
   `pageResponse`), and the one Cloudflare codebase read here works the same way: routes on top, plain functions
   from request to response beneath.
2. Moving to Hono doesn't change how many Worker calls boppin makes. Static files stay free because Cloudflare checks them
   before the Worker runs, and that is `wrangler.jsonc`'s doing.
3. Five things the router does today are not Hono's defaults: HEAD refused on the two bop reads, 405 for a wrong
   method, trailing slashes on bop pages, JSON Refusals for unknown `/api/` addresses, and a size cap on bodies. Each
   has a short fix, and each needs a test before the move.
4. Hono's JSX drops the `blocking="render"` attribute that boppin.de's view transition needs. `raw()` keeps it.
5. The first JSX render and the first route match cost milliseconds, later ones microseconds. Both belong in the
   warm-up that `worker/src/warmup.ts` already does.
6. Hono's docs recommend `defineHandler()` and also mark it experimental.
7. Hono's typed browser caller, `hc`, costs 2.2 KB gzipped and would make the website depend on the Worker's
   types, which the repo forbids. Sharing plain types costs no bytes.
8. If answers are to be checked while running, Valibot is the cheapest library by a wide margin. The OpenAPI route is
   the dearest, and its generated Swift and Kotlin are strict where the boppin apps are lenient on purpose.

## Hono in one example

Hono is a small router: a library that looks at a request's method and address and runs the function registered for
it.

```ts
import { Hono } from "hono";

const app = new Hono<{ Bindings: Env }>();

app.get("/api/v1/music-apps", (c) => Response.json(musicApps(readerCountry(c.req.raw))));

export default app;
```

- A **route** is one line such as `app.get(address, handler)`.
- A **handler** is the function that answers the route.
- The **context**, `c`, is what Hono hands every handler: the request (`c.req`, with the plain `Request` in
  `c.req.raw`), the bindings (`c.env`) and helpers that build answers (`c.json()`, `c.html()`).
- **Bindings** are what Cloudflare passes a Worker as `env`: Durable Objects, rate limits, secrets.
- **Middleware** is a function that runs around handlers, for work many routes share.

## Route files

`app.route("/api", api)` mounts one Hono app inside another at an address, so each file can export its own small app.

- **Documented**: use `app.route()` for a larger app, and give each resource its own file with a Hono instance and
  its handlers. Move a handler out of the route file when it grows.
  ([Best practices](https://hono.dev/docs/guides/best-practices))
- **Documented**: no size at which splitting pays. The docs give no number of routes or lines.
- **Common practice**: one file per subject once there are many subjects, one file for the whole app when it is small.

| Codebase | Hono | Size | How routes are split |
|---|---|---|---|
| [cloudflare/vibesdk](https://github.com/cloudflare/vibesdk/tree/32c9e429cd2712ea5959a89f65ae434162b89229/worker) | 4 | Large, Workers and Durable Objects | About 20 files in `worker/api/routes/`, mounted from `worker/app.ts` |
| [SonicJs-Org/sonicjs](https://github.com/SonicJs-Org/sonicjs/tree/5832fd8bf074ad1bdc4aafdd60620e3f2fad7bfd/packages/core/src) | 4 | Large, Workers | About 25 files in `routes/`, beside `middleware/` and `templates/`, mounted from `app.ts` |
| [stordahl/cardd.cc](https://github.com/stordahl/cardd.cc/tree/48bb9cf319fe5c0fcfdcf6b779d3a38aaa509fe6/src) | 4 | Small, Workers with static files | All in `index.tsx`, with `pages/` and `components/` beside it |
| [cletqui/petithub](https://github.com/cletqui/petithub/tree/657ac63e5067eab10d5c98c6c5843b83cd01564d/src) | 5 | Small, Cloudflare Pages | Five files in `routes/`, beside `components/` and `utils/` |

Hono 5.0.0 came out on 2026-12-08, so petithub was the only codebase found on it.

**Opinion**: boppin has about 20 addresses. The split that pays is not by size but by how a route fails: pages answer
with an HTML message, `/api/` answers with a JSON Refusal. Two or three route files cover that.

### Two traps when mounting

- **Measured**: a mounted app's own `notFound` (Hono's handler for an address no route takes) is ignored. Only the
  top app's runs. The docs say so too ([Hono API](https://hono.dev/docs/api/hono)). For JSON Refusals under `/api/`,
  the API's file ends with `api.all("*", …)`.
- **Measured**: a mounted app's `onError` (Hono's handler for anything thrown) does win over the top app's. So JSON
  for `/api/` and HTML for pages works without checking the address.

## Handlers

There are three ways to write one.

**1. Plain handler.** It gets `c` and returns a `Response`.

**2. `defineHandler()`**, new in 5.0: the handler states its input and answer as schemas, and returns data.

```ts
const readBop = defineHandler({ param: BopId, response: BopAnswer })((c, { param }) => findBop(param.id));
```

**3. Thin route over a plain function.** Hono only picks the route. The work is in a function that knows nothing of
Hono.

```ts
app.get("/api/v1/bops/:id", (c) => readBop(c.req.raw, c.env, c.executionCtx, c.req.param("id")));
```

| | Plain handler | `defineHandler()` | Thin route |
|---|---|---|---|
| Types | Good while written inside the route | Best: input and answer are typed in any file | The function's own signature |
| Tests | Through the app | Through the app | Through the app, or the function alone |
| Leaving Hono later | Rewrite what touches `c` | Rewrite every handler | Replace the route lines |
| Status | Stable | Experimental | Stable |

- **Documented, and the sources disagree**: the [best practices](https://hono.dev/docs/guides/best-practices) tell you
  to use `defineHandler()`. Its [own page](https://hono.dev/docs/helpers/handler) and
  [source](https://github.com/honojs/hono/blob/v5.0.3/src/helper/handler/define-handler.ts) mark it experimental, and
  the source adds that the API might change.
- **Documented**: don't move a handler out of its route and type its argument as `Context`. It loses the route's
  types. Use `defineHandler<Env>()` instead.
- **Measured**: what `defineHandler()` answers to bad input is not a boppin Refusal. A wrong field gives
  400 `{"error":"Validation failed","issues":[…]}`, and a body that isn't JSON gives 400 in plain text. The boppin apps
  need Refusal codes, so every such answer would have to be translated in `onError`.
- **Measured, against the docs**: the docs say the input values are left out of that answer. With Valibot, the message
  in `issues` repeated the value that was sent. boppin keeps typed words out of its logs on purpose, so such messages
  must not be logged.
- **Common practice**: vibesdk uses the third way.
  [`honoAdapter.ts`](https://github.com/cloudflare/vibesdk/blob/32c9e429cd2712ea5959a89f65ae434162b89229/worker/api/honoAdapter.ts)
  turns a function of `(request, env, ctx, context)` into a Hono handler. None of the four uses `defineHandler()`.

**Opinion**: the third way fits boppin, because the plain functions exist and have tests. One part of
`defineHandler()` is worth a second look once it is stable: `respondWith()` lets one handler answer JSON to a script
and a page to a plain form, which is boppin's paste with and without JavaScript.

## Where Hono's defaults differ from today's router

All of these were **measured** in the Workers runtime. The linked docs agree where there are any.

| Today | Hono by default | What keeps today's behaviour |
|---|---|---|
| `GET /api/v1/bops/<id>` and its `/live` refuse HEAD with 405, so a link checker can't start a Re-check | HEAD [runs the GET handler](https://hono.dev/docs/guides/best-practices) and drops the body. `app.on("HEAD", …)` is never called | Check `c.req.method` in the route |
| A wrong method gets 405 with `Allow` | 404 | The [method-not-allowed](https://hono.dev/docs/middleware/builtin/method-not-allowed) middleware. It always adds HEAD to `Allow` where there is a GET, so the two bop reads still need their own check |
| `/s/<id>/` is served like `/s/<id>` | 404, as [strict mode](https://hono.dev/docs/api/hono) is on | `new Hono({ strict: false })` for the pages. For `/api/` leave it on, or `/api/v1/bops/<id>/` starts answering |
| An unknown `/api/` address gets a JSON Refusal | The top app's `notFound` | `api.all("*", …)` last |
| Bodies are read up to a cap (`readSmall`) | `c.req.json()` and `defineHandler()` read all of it | Keep `readSmall(c.req.raw.body, …)`, or use [body-limit](https://hono.dev/docs/middleware/builtin/body-limit) |
| A share ID is matched as written in the address | `c.req.param()` decodes it first (`a%2Fb` becomes `a/b`) | Nothing: `SHARE_ID_PATTERN` still checks it |

## Middleware, failures and bindings

- **Documented**: middleware for one route goes next to its handler, middleware for many goes in `app.use()`.
- **Documented**: `HTTPException` is an exception that carries a ready answer, and `app.onError()` catches whatever is
  thrown. The answer inside an `HTTPException` doesn't know of headers set on `c`.
  ([HTTPException](https://hono.dev/docs/api/exception)) boppin's `Refusal`, thrown and caught in one place, is the
  same idea and can stay: `onError` checks for `Refusal` and calls `refusalAnswer`.
- **Measured**: a Live links socket breaks under middleware that changes headers. The Durable Object's 101 answer passed
  through a plain route, and became a 500 under `secureHeaders()`. The docs
  [warn of it](https://hono.dev/docs/helpers/websocket), and vibesdk skips its header middleware for sockets.
- **Measured**: a header set with `c.header()` before the handler runs is lost if the handler returns a plain
  `new Response()`. Set after the handler, it stays.
- **Measured and from source**: `inAskedFormat` finds a page's options by its `Response` object (the `WeakMap` in
  `website/src/layout.ts`). That object survives when no middleware touches it. Calling `c.header()` after the handler,
  or assigning `c.res`, can make [a new one](https://github.com/honojs/hono/blob/v5.0.3/src/context.ts), and the
  Markdown version would be lost.
- **Documented**: `new Hono<{ Bindings: Env }>()` types `c.env`. Hono exports a type also named `Env`, so its docs
  suggest generating Cloudflare's under another name.
  ([Cloudflare Workers](https://hono.dev/docs/getting-started/cloudflare-workers)) boppin can keep `Env` as long as no
  file imports Hono's.
- **Documented**: Durable Object classes are exported beside the app from the same file.
  ([Example](https://hono.dev/examples/cloudflare-durable-objects)) `worker/src/index.ts` already does this with a
  handler object, and only the function it calls changes. vibesdk does the same in `worker/index.ts`.

**Opinion**: use very little middleware. `pageResponse` sets a page's headers in one place today, which is easier to
follow than headers that arrive from a `use()` in another file.

### Choosing a router build

Hono ships several routers behind one API. `hono` compiles all routes into one pattern on the first request, and
`hono/tiny` walks the list each time.

- **Documented**: `hono` is recommended for most uses and called suitable for Workers, since an isolate (one running
  copy of the Worker) serves many requests. `hono/tiny` is for tight resources.
  ([Presets](https://hono.dev/docs/api/presets))
- **Measured**, with 22 routes:

| | Gzipped | First match | Later matches |
|---|---|---|---|
| `hono` | 8.0 KB | 2.6 to 3.0 ms | 0.2 to 0.3 µs |
| `hono/tiny` | 5.2 KB | 0.2 to 0.4 ms | 1 to 2 µs |

**Opinion**: at boppin's size either works. With `hono`, the first match should happen at start-up, since it takes a
quarter of the 10 ms on this machine. Switching is one import.

### Version to use

**Documented**: 5.0.3 or newer. It fixes two security faults: middleware skipped by one of the routers
(GHSA-4g8q-x826-x59j), and a validator skipped when `Content-Type` is sent twice (GHSA-j3r2-rrfw-mq2r).
([5.0.3](https://github.com/honojs/hono/releases/tag/v5.0.3))

## Checking input and answers with a schema

A schema is a description of data that a library can check a value against while the program runs. TypeScript types are
gone by then. Hono takes any library that follows [Standard Schema](https://standardschema.dev), a shared interface
between such libraries ([Validation](https://hono.dev/docs/guides/validation)).

**Measured**: one schema for a bop answer with 11 links.

| | Gzipped | Load and build the schema | First check | Later checks |
|---|---|---|---|---|
| Written by hand | 0.2 KB | 1 ms | 0.1 ms | 0.2 µs |
| [Valibot](https://valibot.dev) 1.6.0 | 1.5 KB | 1 to 2 ms | 0.5 ms | 3 to 5 µs |
| [Zod Mini](https://zod.dev/packages/mini) 4.6.7 | 5.3 KB | 4 to 7 ms | 1.0 to 1.4 ms | 8 to 9 µs |
| [TypeBox](https://github.com/sinclairzx81/typebox) 0.34.52 | 25.5 KB | 8 to 11 ms | 0.7 to 0.9 ms | 4 µs |
| [Zod](https://zod.dev) 4.6.7 | 26.4 KB | 19 to 22 ms | 2 ms | 9 to 11 µs |
| [ArkType](https://arktype.io) 3.0.10 | 129.5 KB | 62 to 69 ms | 4 to 5 ms | 3 µs |

- **Documented**: a free Worker gets 10 ms of CPU a request and 1 second to start. Cloudflare names building a large
  schema at the top of a file as a common cause of slow starts, and asks for Zod 4.5.0 or newer because earlier ones
  use much more memory. Worker size is capped at 64 MiB, so bundle size is no limit here.
  ([Limits](https://developers.cloudflare.com/workers/platform/limits/))
- **Where sources disagree**: Zod's author says to use regular Zod on a server, as its size doesn't matter there
  ([Zod Mini](https://zod.dev/packages/mini)). Valibot's docs stress size and start-up
  ([comparison](https://valibot.dev/guides/comparison/)). Each is its own maker's view. The numbers above support
  Valibot for boppin, mainly if the browser reads the schema too.
- **Documented**: a package must accept Hono 5. `hono-openapi` 1.6.0 asks for Hono 4, and npm refused to install it
  beside 5. `@hono/zod-openapi`, `@hono/zod-validator` and `@hono/standard-validator` accept 5.

**Opinion**: boppin's input is one text field, read with a size cap and treated as empty when malformed. A schema adds
little there. Its answers are built by typed functions and pinned by saved answers. A schema earns its place only if
someone reads answers they can't trust, and the browser reading its own Worker is hardly that.

## Sharing types with the browser

`hc` is Hono's typed caller: the browser imports the type of the Worker's app, and calls endpoints as functions.

```ts
const api = hc<typeof app>("/");
const answer = await api.api.v1.bops[":id"].$get({ param: { id } });
```

- **Measured**: 2.2 KB gzipped, against 0.1 KB for a small function around `fetch`.
- **Documented**: it works only if routes are chained (`new Hono().get(…).post(…)`), answers go through `c.json()`
  with a status, and `c.notFound()` isn't used. Editors slow down as routes grow, and both sides need the same Hono
  version. Answers from `onError` aren't in the types unless added by hand. ([RPC](https://hono.dev/docs/guides/rpc))
- **From source**: a handler that returns a plain `Response.json()`, as boppin's do, gives `hc` no type for the answer.
- **Common practice**: none of the four codebases uses it.

**Opinion**: it doesn't fit. The website would have to import the Worker's types, and the root `CLAUDE.md` forbids the
website to import `worker/`. The alternative is to move `BopAnswer`, `SuggestionsAnswer` and `RefusalAnswer` from
`worker/src/app-answers.ts` into the library of their subject and import them with `import type` on both sides. That
adds no bytes.

## Sharing the shape with Swift and Kotlin

OpenAPI is a file format that describes an API, from which tools generate code in other languages.

- **Documented**: [`@hono/zod-openapi`](https://github.com/honojs/middleware/tree/main/packages/zod-openapi) writes one
  from Zod schemas. Every route is then declared with its own `createRoute()`, and the app is an `OpenAPIHono` instead
  of a `Hono`.
- **Measured**: 111 KB gzipped for a small app, against 8 KB for Hono.
- **Documented, Swift**: in Apple's generator, enums and alternatives are closed by default, so decoding fails on an
  unknown value. An open enum takes a special pattern in the description.
  ([Useful OpenAPI patterns](https://github.com/apple/swift-openapi-generator/blob/main/Sources/swift-openapi-generator/Documentation.docc/Articles/Useful-OpenAPI-patterns.md))
- **Documented, Kotlin**: OpenAPI Generator adds a case for unknown enum values only when asked
  (`enumUnknownDefaultCase`), and only one of its JSON libraries honours it fully. `oneOf` and `anyOf` are listed as
  unsupported, with an option that wraps them for one HTTP library only. ([Kotlin generator](https://openapi-generator.tech/docs/generators/kotlin))

What that means for boppin: `libs/bop/cases/reading-a-bop.json` says one unreadable link costs that link alone, and a
music app ID the boppin app doesn't know is kept. `Bops.swift` does this with small wrapper types, and `Bops.kt` reads
field by field. A description can keep unknown IDs by calling them plain strings. Nothing in the pages read describes
skipping one bad item in a list, so the lenient reading would be written by hand on top of the generated code.

**Opinion**: not worth it for five endpoints. The saved answers already fail both boppin apps' tests when a shape
changes, which is what a shared description would be for.

## JSX on the server

JSX is HTML written inside TypeScript. Hono's version turns it into a string on the server, with no React.

```tsx
const Song = ({ title }: { title: string }) => <h1>{title}</h1>;
```

**Setup, documented**: `"jsx": "react-jsx"` and `"jsxImportSource": "hono/jsx"` in `tsconfig.json`, and files named
`.tsx`. ([JSX](https://hono.dev/docs/guides/jsx))

**Layouts**

- **Documented**: either a component that takes `children`, or the
  [`jsxRenderer`](https://hono.dev/docs/middleware/builtin/jsx-renderer) middleware, which wraps whatever a handler
  passes to `c.render()`.
- **Common practice**: the two small codebases use `jsxRenderer`.
- **Opinion**: a component fits boppin better. `renderPage(options, nonce)` stays a plain function that start-up can
  call, and that tests and `inAskedFormat` can use without a request.

**Escaping**

- **Measured**: text and attributes are escaped for `& < > " '`, the same five as `website/src/html.ts`.
- **Documented**: addresses in `href` are not checked, and `javascript:` is written out as it is. Today's `html.ts`
  doesn't check them either.

**Raw CSS and scripts**

- **Measured**: CSS or JavaScript written as text inside `<style>` or `<script>` is escaped, which breaks it
  (`a<b&&c` becomes `a&lt;b&amp;&amp;c`). Pass it through `raw()` or `dangerouslySetInnerHTML`. `raw()` does the job
  of today's `trusted()`.
- **Documented**: Hono's `css` helper, for styles written beside components, is
  [experimental](https://hono.dev/docs/helpers/css). So are `Suspense` and `ErrorBoundary`. boppin needs none of them.

**Head tags: one real problem**

- **Measured and from source**: `<link rel="expect" href="#x" blocking="render" />` comes out without `blocking`.
  Hono [takes the attribute off](https://github.com/honojs/hono/blob/v5.0.3/src/jsx/intrinsic-element/components.ts) as
  part of its handling of head tags. `website/src/layout.ts` needs it to hold the first paint for the view transition.
  Nothing fails visibly: the page renders and the transition just stops being held. `raw('<link … blocking="render">')`
  inside `<head>` keeps it.
- **Measured**: `<title>`, `<meta>` and `<link>` written in `<head>` keep their order. A `<link>` written in the body is
  moved to the head.

**Whitespace, measured**: a line break between two elements disappears, so `</b>` and `<i>` on separate lines end up
touching. Inline elements that need a gap need `{" "}`.

**CSP nonces**

A nonce is a random value in both the `Content-Security-Policy` header and each inline script, so the browser runs only
those scripts.

- **Documented**: [`secureHeaders()`](https://hono.dev/docs/middleware/builtin/secure-headers) makes one per request,
  and components read it with `c.get("secureHeadersNonce")`.
- **Measured**: it also sets about ten other headers, among them `Strict-Transport-Security` and
  `Referrer-Policy: no-referrer` (boppin sends `strict-origin-when-cross-origin`), puts them on JSON answers too, and
  breaks sockets as above.
- **Common practice**: petithub wrote its
  [own nonce middleware](https://github.com/cletqui/petithub/blob/657ac63e5067eab10d5c98c6c5843b83cd01564d/src/utils/headers.tsx)
  and keeps it off its API. SonicJs has its own header middleware too.
- **Opinion**: keep passing `nonce` to the page as a value, as today.

**CPU, measured**: a made-up 57 KB page with 11 links.

| | First render | Later renders |
|---|---|---|
| Template strings | 0.6 ms | 35 to 55 µs |
| Hono JSX | 2.9 to 3.4 ms | 80 to 100 µs |

A tree of components without `async` renders straight to a string, so `warmUp()` can render it at start-up as it does
now. The real pages are #482's to measure.

## Static files and Worker calls

- **Documented**: requests for static files are free and unlimited, and don't count towards the 100,000 a day.
  ([Billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/))
- **Documented**: by default a matching file is served without running the Worker. `run_worker_first` turns that round,
  and then each such request counts. `wrangler.jsonc` doesn't set it.
  ([Routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/))
- **Documented**: a `_headers` file sets headers on static files only. A page that becomes static gets its
  `Content-Security-Policy` from there, and can't have a nonce per request.
  ([Headers](https://developers.cloudflare.com/workers/static-assets/headers/))
- **Documented**: after a deploy, an old page can ask for a script that the new version no longer has, and the other way
  round for a few seconds. This bears on #483 if scripts become hashed files.
  ([Version skew](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/))

One set of endpoints doesn't lower the number of calls either: a paste, a search and a socket are one call each in both
sets.

## Tests

- **Documented**: `app.request(address, init, env)` calls the app without a server and returns the `Response`.
  ([Testing](https://hono.dev/docs/guides/testing)) **From source**: a fourth argument takes the execution context.
  **Measured**: without it, reading `c.executionCtx` throws and the answer is a 500. boppin's handlers use
  `ctx.waitUntil`, so its tests must pass it.
- **Documented**: [`testClient(app)`](https://hono.dev/docs/helpers/testing) is `hc` for tests, and needs chained routes
  as `hc` does.
- **Documented**: for Workers, Hono points to Cloudflare's Vitest plugin
  ([example](https://hono.dev/examples/cloudflare-vitest)), which runs tests inside the Workers runtime with
  `createExecutionContext()` and `waitOnExecutionContext()`.
  ([Test APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/)) boppin already uses it.

**Opinion**: nothing in the tests has to change. They call `createRouter(options).fetch(request, env, ctx)`, and a Hono
app has the same `fetch`. So the existing router tests can prove that the new router answers as the old one did. They
also write the saved answers, which would show any changed byte of JSON.

## Options for the later tickets

Each recommendation is an **opinion**, and the ticket decides.

### #482 Does Hono's JSX work everywhere the pages are built, and what does it cost?

Not a choice but a list to try on the real Bop page:

- `blocking="render"` through `raw()`, with a test that the attribute is in the page.
- Gaps between inline elements, by comparing the old and new HTML.
- `warmUp()` rendering JSX at start-up, and the first route match beside it.
- CPU on Cloudflare, not only locally.
- The lint rule for readonly parameters, which will want Hono's `Context` in the `allow` list of `.oxlintrc.jsonc`.

### #485 What does the one set of endpoints look like?

- **A** boppin.de calls the boppin apps' `v1` endpoints as they are, and builds rows and texts itself.
- **B** One address, two formats: the caller's `Accept` header picks JSON data or HTML rows.
- **C** Keep two sets over the same shared functions, as today.

**Recommended: A.** It leaves one answer per thing to version and test. B keeps two formats alive behind one address.
Three things to settle in the ticket:

- `GET /api/v1/bops/<id>` can start a Re-check, and the `/links` read it would replace answers the real links only. A
  bop page coming back from the background must not start one by accident.
- A paste without JavaScript still needs a form address that answers with a redirect or a page. Treat it as a page
  route, not as part of the API.
- Old addresses are one extra route line each, so keeping them for a while costs little.

### #486 Where is the shape of an answer written down, and who reads it?

- **A** TypeScript types in the subject's library, read by the Worker and the browser. Saved answers keep the boppin
  apps in step.
- **B** Valibot schemas in the same place, giving both the type and a check. 1.5 KB gzipped if the browser runs it.
- **C** Zod schemas with OpenAPI, and generated Swift and Kotlin.

**Recommended: A.** It costs nothing at run time, and B can follow later in the same file if a check is ever wanted. C
costs the most and works against the boppin apps' lenient reading.

### #487 Where does each kind of code live?

- **A** Hono's router only in `worker/`, `hono/jsx` only in `website/`, none in `libs/`. The website stays a library of
  pages.
- **B** The website becomes a Hono app of its own that the Worker mounts with `app.route()`.
- **C** Everything that answers a request moves into `worker/`, and `website/` goes.

**Recommended: A**, with this shape in `worker/src/`:

| File | Holds |
|---|---|
| `index.ts` | The exports, as now |
| `router.ts` | `createRouter(options)`: builds the app, mounts the route files, `notFound` and `onError` for pages |
| `routes/pages.ts` | Pages, `robots.txt`, the form post |
| `routes/api.ts` | The endpoints, the JSON `onError`, the closing `all("*")` |
| `routes/old-addresses.ts` | Addresses kept for pages left open, easy to delete |

Routes are thin, over the plain functions that exist. `createRouter(options)` stays, since that is how tests pass in
stand-ins. B makes pages depend on bindings and the looks for a bop, which the website doesn't know today.

### #488 Which tests do the website and the boppin apps share?

- **A** Saved answers and rule cases stay the shared part, and the browser code's tests start reading the saved answers
  as the boppin apps' tests do.
- **B** Shared schemas check answers in every TypeScript test as well.
- **C** Contract tests generated from OpenAPI.

**Recommended: A.** It follows from choosing A in #485: once the browser reads `/api/v1/bops`, the files in
`libs/*/answers/` and the stand-in server fit it too. The table of router differences above is worth pinning in Worker
tests before the move.

### #489 In what order does the move land?

- **A** Router, then templates to JSX, then scripts, then endpoints.
- **B** Templates first, router last.
- **C** Endpoints first, on today's router.

**Recommended: A for the start.** The router can change with no visible difference, and existing tests prove it. JSX
needs no router, so the two are separate PRs either way. The order of scripts and endpoints depends on #483 and #485: a
browser that builds rows itself is easier to write once its scripts are modules.

### Handlers, for #487 as well

- **A** Thin routes over plain functions.
- **B** `defineHandler()` everywhere, as Hono's docs recommend.

**Recommended: A now.** Look at B again once Hono drops the experimental mark.

## Not confirmed

- CPU on Cloudflare's machines. All timings come from Node on one server, so compare them with each other and not with
  the 10 ms directly.
- That matching a route at start-up takes the cost off the first request in production.
- What JSX costs on boppin's real pages. The page measured was made up.
- How generated Swift and Kotlin behave on a bop answer. This rests on the generators' docs, as nothing was generated.
- When `defineHandler()` becomes stable. No date was found.
- That Hono 5 holds up in larger codebases. It was ten days old, and three of the four codebases run Hono 4.

## How it was measured

- Sizes: esbuild 0.28.2, minified, then gzip, one small entry file per library.
- Timings: Node 26.15.0 on a Linux server, with code generation from strings turned off as in Workers, three runs each.
  "Load" includes reading the module.
- Behaviour: Hono 5.0.3 in the Workers runtime through `@cloudflare/vitest-plugin` 1.13.0, in an empty project outside
  this repo.
- Hono's docs were read as Markdown at
  [`honojs/website@192cc11`](https://github.com/honojs/website/tree/192cc118a00d87e823409bccf4a3c12c4979699d/docs), and
  its source at [v5.0.3](https://github.com/honojs/hono/tree/v5.0.3). The links above go to the published pages.
- This file starts the `research/` folder. The repo had no place for such notes.
