# The screenshots branch

This branch holds screenshots of boppin and nothing else. It shares no history with `main` and is
never merged into it, so images never weigh down `main` or a clone of it. PRs, the README and docs
link here instead.

## Layout

```
screenshots/<commit sha>/<page>-<width>-<theme>.webp
```

- `<commit sha>` is the full sha of the commit the screenshots show: for a PR, the PR branch's
  commit they were taken on. Every screenshot of one commit goes in that commit's folder.
- File names say what is on screen, then the viewport width and the colour scheme, for example
  `share-cover-copied-375-dark.webp`. Prefer `.webp` taken at 1× pixel density, around
  50–250 KB. A `.gif` is fine for motion.
- Add files and never change or delete them, so a link someone already posted keeps showing the same image.

## Linking to a screenshot

Link through `github.com` with `?raw=true`:

```
https://github.com/IIxauII/boppin/blob/screenshots/screenshots/<commit sha>/<file>?raw=true
```

In a PR body, use `<img src="…" width="…" alt="…">` so you can size it; in Markdown docs,
`![alt](…)` works too.

## Adding screenshots without leaving your branch

Nothing has to be checked out. Write the new files into this branch's tree with git plumbing,
then push:

```
git fetch --no-recurse-submodules origin screenshots
export GIT_INDEX_FILE=/tmp/screenshots.index
git read-tree origin/screenshots
git update-index --add --cacheinfo 100644,$(git hash-object -w shot.webp),screenshots/<commit sha>/shot.webp
git push origin $(git commit-tree $(git write-tree) -p origin/screenshots -m "Screenshots of <commit sha>"):refs/heads/screenshots
unset GIT_INDEX_FILE
```

Or check it out in its own worktree: `git worktree add ../screenshots screenshots`.
