#!/usr/bin/env bash
# PROTOTYPE for #17. Exit 0 when nothing the Worker is built from changed between this commit and the tip of
# main. "Is this commit the tip" is not enough once app changes skip the deploy: an app merge would move the
# tip past a Worker merge still waiting to deploy, and nothing would ever deploy it.
# The exclusions are deploy.yml's paths-ignore.
set -euo pipefail
git fetch -q origin main
git diff --quiet "$1" FETCH_HEAD -- . \
  ':!ios/**' ':!android/**' ':!docs/**' ':!*.md' ':!scripts/listing/**' ':!scripts/compare/**' \
  ':!.github/workflows/ios-*.yml' ':!.github/workflows/android-*.yml'
