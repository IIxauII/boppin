## Rule cases

`<subject>/cases/` pins the rules that the Worker, boppin.de and the boppin apps share.

- A case names the builds that follow it in `builds` (`worker`, `website`, `ios`, `android`). Each build's tests run every case that names it.
- A PR that changes a case changes every build it names, so drift never reaches `main`.
- State a rule once: in a case, in the look (`look/`), or in a file a script writes into each build. Never again by hand in a build.
- A PR that adds a rule or a test adds its line to `<subject>/scenarios.json`: the test that covers it in each build (`<path>#<words of the test's name>`), or a gap and why. `mise run check` fails on a missing one.

## Saved answers

`<subject>/answers/` keeps what the Worker answers, for the website's and the boppin apps' tests. Each endpoint has its own version (`docs/adr/0003-each-endpoint-is-versioned-on-its-own.md`).

- `saved/v<N>/` is written by the Worker's tests, which fail when an answer no longer matches. To rewrite it on purpose, run `mise run //worker:test -- -u` and commit the changed files.
- `by-hand/v<N>/` holds answers the Worker's tests can't produce on demand, such as an unknown music app. They have the same form plus a first field, `"byHand"`, saying why. Nothing compares them with the Worker.
  - The stand-in server (`tools/stand-in/`) serves one to a UI test whose paste names it. A GET has no body to name one, so it is served at its own address when no saved answer has it.
  - `"holdSeconds"` holds the answer that long. `"dropsConnection": true` closes the connection instead.
- Removing a field or changing its meaning needs a new version: add `v<N+1>` beside the old one, keep the old one and its saved answers, and open one issue per boppin app.
