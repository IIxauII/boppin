#!/usr/bin/env bash
# usage: .github/affected.sh <base> <head>
# What the commits between two revisions affect, for the workflows' `affected` steps: mise's answer as
# `--affected-json` prints it, with `onlyMarkdown` added. mise's reasons go to stderr, into the run's log.
#
# A change that is only Markdown affects nothing. Left to mise, a docs file in no project selects every
# project (see the root mise.toml), so a typo fix would redeploy boppin.de and build both boppin apps.
# No build, test or script reads a .md file. Markdown in website/public/ or in a folder of ios/ or
# android/ is left to mise all the same: every file there ships, as a static file or inside a boppin app.
#
# Needs only bash, git, mise and jq: the `affected` jobs install no Node.
set -euo pipefail

base="$1"
head="$2"

# The three dots mise compares with. --no-renames, so a file renamed to .md is also listed under its old name.
changed="$(git diff --no-renames --name-only "$base...$head")"

only_markdown=false
if [ -n "$changed" ]; then
  only_markdown=true
  while IFS= read -r file; do
    case "$file" in
      website/public/* | ios/*/* | android/*/*) only_markdown=false ;;
      *.md) ;;
      *) only_markdown=false ;;
    esac
  done <<< "$changed"
fi

if [ "$only_markdown" = true ]; then
  {
    echo "Only Markdown changed ($base...$head), so nothing is affected:"
    echo "$changed"
  } >&2
  jq -n '{onlyMarkdown: true, projects: []}'
  exit 0
fi

# Both revisions given, or in Actions mise takes GITHUB_SHA, the commit that started the run, as the head.
# --affected-committed, so mise reads the same commits as the rule above and nothing from the working tree.
mise run --affected --affected-committed --affected-base "$base" --affected-head "$head" --affected-explain --dry-run '//...:check' >&2
mise run --affected --affected-committed --affected-base "$base" --affected-head "$head" --affected-json '//...:check' | jq '. + {onlyMarkdown: false}'
