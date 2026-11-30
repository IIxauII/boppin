# App API prototype

Throwaway prototype for #18 (map: #2). Never merged: the decision is in #18's resolution comment.

- `app-api.html`: open it in a browser, nothing to install. Scenarios of what the person sees next to each call and its answer. Built from `template.html` and `samples.json` by `node docs/prototypes/app-api/build.mjs`.
- `samples.json`: answers of the throwaway routes in `src/app-api.prototype.ts`, taken by `capture.mjs` against a local Worker (`npm run migrate:local`, `npx wrangler dev --port 8799`) without the Tidal and YouTube secrets. Answers marked "by hand" in the page are not in it.
- `giving-up.mjs`: hangs up on a paste and asks again. Inconclusive on a local Worker.
- `public/.well-known/`, `public/_headers`: placeholder files that showed the static assets serve both with the JSON content type, locally.

Nothing was run on a phone or on the deployed Worker.
