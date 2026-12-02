# A bop's saved answers

What the Worker answers with a bop, for the website's and the boppin apps' tests. `POST /api/v<N>/bops`
answers `{ "bop", "looking" }`: the bop holds everything a bop page shows, its `musicApps` already in
the Worker's order for the request's country, each with `real` true for a Real link and false for a
Search link. `shown` is how many come before More apps. `looking` is true while any look runs for the
bop, and the boppin app listens for Live links then. A refused paste answers a Refusal instead, saved
with the paste's in `libs/paste/answers/`.

A share ID is random, so every saved bop holds `Ab3dE9xZ` in its place.

`saved/` is written by the Worker's tests and never edited by hand: a new song, a known song, a second
paste while a look runs, and a bop whose look ended with a music app not answering (its link stays a
search link). `by-hand/` holds hand-written answers, marked `"byHand"`: a music app no boppin app knows
yet. "Saved answers" in the root `CLAUDE.md` says how both work and how to rewrite the
saved ones on purpose.
