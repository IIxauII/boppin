#!/usr/bin/env bash
set -euo pipefail

# A re-run follows the deploy.yml of the commit that started it, so it could ship new code with old steps.
started="$(gh api "repos/$GITHUB_REPOSITORY/contents/.github/workflows/deploy.yml?ref=$GITHUB_SHA" --jq .sha)"
[ "$started" = "$(git rev-parse HEAD:.github/workflows/deploy.yml)" ] || {
  echo "::error::deploy.yml changed on main since $GITHUB_SHA started this run. Start a new run: gh workflow run deploy.yml"
  exit 1
}
