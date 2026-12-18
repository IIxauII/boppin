# PROTOTYPE for #482: the Bop page in Hono's JSX

Throwaway, never merged. On this branch every page goes through one JSX layout (`layout.tsx`), and the Bop page's body is
JSX (`bop-page.tsx`, `parts.tsx`). `/s/<id>?today` draws a Bop page as `main` does. Hono 5.0.3, on `main` at a07f62a.

| Run, from the repo's root | What it shows |
|---|---|
| `mise x -- node website/src/prototype-jsx/compare.mjs <folder>` | 12 Bop page states and the landing page both ways in Chromium: every DOM difference, and pictures at 390 and 1280 px, light and dark |
| `mise x -- node website/src/prototype-jsx/bench.mjs 25` | CPU time in fresh workerd processes (Linux only) |

## What came out

- **Tools**: two lines in `tsconfig.base.json` (`jsx`, `jsxImportSource`) are enough for tsc, wrangler, the Worker's vitest,
  the website's vitest and the page checks' esbuild.
- **Markup**: the same DOM and the same pixels in all 13. Only the spelling differs: `/>` on void elements, and
  `data-spin=""` for `data-spin`. 31 tests match that spelling (1 website, 30 Worker); with it evened out they pass.
- **Page checks**: 210 of 211. The other (a cover's retries) failed 1 time in 20 here and 1 in 20 on `main`'s code.
- **Size**: the Worker's upload goes from 103.4 to 114.3 KB gzipped, with both versions of the Bop page in it.
- **CPU**, median of 25 fresh processes, all of workerd's threads, not measured on Cloudflare:

| | Today | JSX |
|---|---|---|
| First page, 1 warm-up render (as now) | 1.1 ms | 2.2 ms |
| First page, 20 warm-up renders | 0.8 ms | 1.8 ms |
| Second page, 1 / 20 warm-up renders | 2.2 / 0.3 ms | 7.2 / 1.1 ms |
| After thousands of pages | 0.14 ms | 0.39 ms |

- **Warm-up** renders JSX in one go, without promises. A page through Hono's `jsxRenderer` can't be drawn at start-up, as
  its nonce needs random values.
- **One row component** (`suggestion-row.tsx`) gives today's markup on the server and in the browser. In the browser it is
  8.6 KB gzipped, against 1.4 KB for the same rows by plain DOM calls.

## Traps

- **`blocking="render"`** is dropped from a JSX `<link>`, and tsc accepts it. `raw()` keeps it, and
  `website/test/layout.test.ts` already fails without it.
- **A lost gap**: text and an `<a>` on two lines touch. The "Saved" notice needs `{" "}`. No test fails without it; the
  pictures do.
- **`dangerouslySetInnerHTML` on an `<svg>`** throws while rendering, and tsc accepts it. `{raw(…)}` inside it works.
- **Each `<svg>` is slow**, as Hono opens a context for it. Drawn per page, the Bop page's 41 took more than half of the
  render time. `parts.tsx` draws them once, at start-up.
- **Importing `hono/jsx`** as a value brings all of it, 11.6 KB gzipped more. A `.tsx` file needs only its types.
- **`data-spin` with no value** comes out as `data-spin="true"`, so it is written `data-spin=""`.
