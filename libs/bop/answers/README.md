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
yet, fields no Worker answers yet, with no album and no cover, a music app that takes 20 s to
answer, and the new song held 3 s, for a recording of the record landing, which the stand-in server holds
for their `holdSeconds`. "Saved answers" in the root `CLAUDE.md` says how both work and how to rewrite the
saved ones on purpose.

`saved/v1/bops/read/` holds `GET /api/v1/bops/<id>`, the read a boppin app makes when it opens a Claimed
link. It answers the same `{ "bop", "looking" }` and opens the bop as its bop page does: a read of a Due
bop starts a Re-check and answers `looking` true, unless a Preview bot reads it. `known-bop.json` is a read of a known bop,
`starts-recheck.json` a read that starts a Re-check, and `no-such-bop.json` the refusal for a bop that
doesn't exist or an ID that isn't a share ID. `by-hand/v1/bops/read/` holds two reads under share IDs of their
own, which the stand-in serves at their address: `held.json`, the known bop held for its `holdSeconds`, for a Claimed link's wait, and
`no-answer.json`, a connection closed with no answer.

`saved/v1/bops/live/` holds the Live links of `GET /api/v1/bops/<id>/live`. Its `snapshot`, `link` and
`done` files are messages on the socket, each as `{ request, message }`: the bop's real links when the
socket opens, each new one as a look finds it, then the look's end, after which the Worker closes the
socket. A message names the music app by `id`, as a bop does. `no-such-bop.json` is the refusal for a bop
that doesn't exist, an ordinary answer with `status` and `body`.
