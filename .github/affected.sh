#!/usr/bin/env bash
# usage: .github/affected.sh <base> <head>
# What the commits between two revisions affect, for the Checks and deploy workflows' `affected` steps: mise's answer as
# `--affected-json` prints it. mise's reasons go to stderr, into the run's log. Markdown selects nothing
# by `[monorepo].affected_ignore` in the root mise.toml.
#
# Needs only bash, git and mise: the `affected` jobs install no Node.
set -euo pipefail

base="$1"
head="$2"

# Both revisions given, or in Actions mise takes GITHUB_SHA, the commit that started the run, as the head.
# --affected-committed, so mise reads only the commits and nothing from the working tree.
mise run --affected --affected-committed --affected-base "$base" --affected-head "$head" --affected-explain --dry-run '//...:check' >&2
mise run --affected --affected-committed --affected-base "$base" --affected-head "$head" --affected-json '//...:check'
