# The bop's saved answers

What the Worker answers at `/api/v<N>/bops`, for the website's and the boppin apps' tests. `saved/` is
written by the Worker's tests and never edited by hand; `by-hand/` holds hand-written answers, marked
`"byHand"`. "Saved answers" in the root `CLAUDE.md` says how both work and how to rewrite the saved ones
on purpose.

`saved/v1/bops/live/` holds the Live links of `GET /api/v1/bops/<id>/live`. Its `snapshot`, `link` and
`done` files are messages on the socket, each as `{ request, message }`: the bop's real links when the
socket opens, each new one as a look finds it, then the look's end, after which the Worker closes the
socket. A message names the music app by `id`, as a bop does. `no-such-bop.json` is the refusal for a bop
that doesn't exist, an ordinary answer with `status` and `body`.
