#!/usr/bin/env bash
set -euo pipefail

base="$1"
head="$2"

# Without --affected-head, mise in Actions takes GITHUB_SHA, the commit that started the run.
mise run --affected --affected-committed --affected-base "$base" --affected-head "$head" --affected-explain --dry-run '//...:check' >&2
mise run --affected --affected-committed --affected-base "$base" --affected-head "$head" --affected-json '//...:check'
