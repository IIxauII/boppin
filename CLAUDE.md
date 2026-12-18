## Agent skills

### Issue tracker

Issues are tracked in this repo's GitHub Issues (via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Rules

- Node and pnpm come from mise: prefix with `mise x --` if they aren't on PATH. `mise tasks --all` lists every task. Run `mise run check` before a PR.
- Always follow DRY.
- No comment by default. Write one only for a why the code can't show, in one sentence, three lines at most.
- No documentation by default. What a session can look up in the code or work out on the fly stays unwritten. Only what it would get wrong without being told gets a line, in the nearest `CLAUDE.md`. An ADR is only for an architecture decision we stand by.
- A folder imports only what its `package.json` declares, and the website never imports `worker/`. Code becomes a library only when two builds use it.
- A rule that builds share is stated once, in `libs/`. A PR that changes it changes every build that follows it.
- Within an API version, answers only gain fields. Anything else is a new version. Before changing an answer, read `libs/CLAUDE.md`.
- Screenshots never go on `main`: `git show origin/screenshots:CLAUDE.md`.
