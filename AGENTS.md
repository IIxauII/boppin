# The screenshots branch

This branch holds pictures of boppin and nothing else. It shares no history with `main` and is
never merged into it, so images never weigh down `main` or a clone of it. PRs, the README, docs and
the files on `main` that name a set of pictures link here instead.

## Layout

Three kinds of picture, each in a top folder of its own:

```
screenshots/<commit sha>/<file>                     pictures for PRs and docs
references/<app>/<commit sha>/<file>.png            what a boppin app's Screens run compares with
listing/<commit sha>/<store>/<locale>/<file>        store listing images
```

`<commit sha>` is always the full sha of the commit the pictures were made from: for a PR, the PR
branch's commit they were taken on. Every picture of one kind from one commit goes in that commit's
folder.

`<locale>`, here and in file names, is a language code as fastlane names it, for example `en-US` or
`de-DE`.

### `screenshots/<commit sha>/`: pictures for PRs and docs

- boppin.de's are named for what is on screen, then the viewport width and the colour scheme:
  `<page>-<width>-<theme>`, for example `bop-page-copied-375-dark.webp`.
- The boppin apps' start with `ios-` or `android-`, then what is on screen, the locale where the
  screen shows text, and the colour scheme, for example `ios-bop-page-de-DE-dark.webp`.
- Prefer `.webp` taken at 1× pixel density, around 50–250 KB. A `.gif` is fine for motion.

### `references/<app>/<commit sha>/`: what a Screens run compares with

A Screens run is the workflow that captures a boppin app's screens on a PR labelled `screens` and
fails when one differs from its reference.

- `<app>` is the boppin app: `ios` or `android`.
- One set of references per folder, `.png` only, recorded on the runner the Screens run uses, so a
  comparison never fails on how another machine draws.
- A line on `main` names the folder the Screens run uses (`ios/references.txt`, `android/references.txt`);
  a new set moves that line in the same PR.
- A set is every screen the run compares, never some of them: a run fails on a screen without a
  reference and on a reference without a screen.

#### Recording a set

When a Screens run fails on a change you meant, or on a new screen, its own pictures become the new set:

1. Download the run's files: `gh run download <run-id> -n ios-screens -D <folder>` (`android-screens`
   for Android). `<folder>/commit.txt` names the PR branch's commit the pictures are of: that is
   `<commit sha>`.
2. Look at every picture in `<folder>/screens/`, and at `<folder>/diffs/`, which marks what changed in
   magenta. Record only what you meant.
3. Add every file of `<folder>/screens/` as it is, PNG and name unchanged, under
   `references/<app>/<commit sha>/`, with the steps in "Adding pictures without leaving your branch"
   below. Name the commit `References for <app> at <commit sha>`.
4. On your PR branch, put `<commit sha>` as the one line of `<app>/references.txt`, push, and run
   Screens again: it compares with the new set and passes.

### `listing/<commit sha>/<store>/<locale>/`: store listing images

- `<store>` is `app-store` or `google-play`: a store's screenshots, and nothing else. The iOS release
  hands `app-store/` to fastlane's deliver, which takes every picture in it for a screenshot.
- One set, `listing/a24270614314d5b7581c62939d661f55e093caea/`, also has `app-store-creative-assets/`: a header
  and a search results image for the App Store that were made and never used. The listing has neither, by
  the owner's decision (issue #371), no line on `main` names that set, and no new set gets such a folder.
- `.png` or `.jpg`, at the sizes the store asks for. Where a store takes more than one size, the
  file name says which, for example `1-1320x2868.png`.
- A line on `main` names the `listing/<commit sha>/` the listing uses; a new set moves that line.

## Add, never change

On all three, folders and files are only ever added: never change, move or delete one. A link
someone already posted, and an older commit on `main` that names a folder, keep showing the same
pictures. A new or corrected picture goes in a new commit's folder.

## Linking to a picture

Link through `github.com` with `?raw=true`, with the picture's path on this branch:

```
https://github.com/IIxauII/boppin/blob/screenshots/screenshots/<commit sha>/<file>?raw=true
https://github.com/IIxauII/boppin/blob/screenshots/references/<app>/<commit sha>/<file>.png?raw=true
https://github.com/IIxauII/boppin/blob/screenshots/listing/<commit sha>/<store>/<locale>/<file>?raw=true
```

In a PR body, use `<img src="…" width="…" alt="…">` so you can size it; in Markdown docs,
`![alt](…)` works too. A tool that needs the files themselves reads them with
`git show origin/screenshots:<path>` after the `git fetch` line below.

## Adding pictures without leaving your branch

Nothing has to be checked out. Write the new files into this branch's tree with git plumbing,
then push. The path in `--cacheinfo` decides which of the three folders a file lands in:

```
git fetch --no-recurse-submodules origin screenshots:refs/remotes/origin/screenshots
export GIT_INDEX_FILE=/tmp/screenshots.index
git read-tree origin/screenshots
git update-index --add --cacheinfo 100644,$(git hash-object -w shot.webp),screenshots/<commit sha>/shot.webp
git push origin $(git commit-tree $(git write-tree) -p origin/screenshots -m "Screenshots of <commit sha>"):refs/heads/screenshots
unset GIT_INDEX_FILE
```

Repeat the `update-index` line once per file. Name the commit for what it adds:
`Screenshots of <commit sha>`, `References for <app> at <commit sha>`, or
`Listing images of <commit sha>`. If the push is refused because someone else pushed first, run
it all again from the `git fetch` line.

The `fetch` names where `origin/screenshots` goes, so it also works in a clone that fetches only
one branch, such as a CI checkout.

Or check it out in its own worktree: `git worktree add ../screenshots screenshots`.
