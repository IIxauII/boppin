## Agent skills

### Issue tracker

Issues are tracked in this repo's GitHub Issues (via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Screenshots

Screenshots never go on `main`. They live on the orphan `screenshots` branch, one folder per commit
(`screenshots/<commit sha>/`), and PRs and docs link them from there. That branch's `CLAUDE.md`
says how to add files without checking it out, and how to link them:
`git show origin/screenshots:CLAUDE.md`.

### Comments

No comment by default: the code says what it does. Comment only the why it can't say: an approach picked over the obvious alternative, a constraint or business rule that forces it, a gotcha, or what a module connects to at its edges.

### Tooling

Node and pnpm come from `mise.toml`. If `node` or `pnpm` is not on PATH, run `mise install`, then prefix commands with `mise x --` (for example `mise x -- pnpm test`). Install dependencies with `mise run install`. The local gate before a PR is `mise run check`. It leaves out the page checks: after a change to `src/ui/`, `scripts/page-checks/` or a module `scripts/page-checks/render.ts` imports, also run `mise run page-checks` (Chromium, installed once with `mise run browsers`). The deploy workflow runs them too, and a failing one stops the deploy.
