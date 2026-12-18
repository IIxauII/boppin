# Reading a paste's saved answers

What the Worker answers at `POST /api/v<N>/suggestions` (`saved/v<N>/suggestions/`), and the Refusals
the Worker's app endpoints answer, for the boppin apps' tests; and what boppin.de's own paste endpoint
answers its page's script (`saved/v<N>/paste/`), for the page checks.

Suggestions answer `{ "kind", "songs" }`. `kind` is `words`, `link` or `isrc`: a link or an ISRC gets
no songs, and the boppin app shows its "Bop this link" or "Bop this ISRC" row. Each of up to five songs
has `title`, `artist`, `cover` (or null), `album` (only when another song has the same title and
artist, else null) and `link`, the text the boppin app pastes when it is picked. Too few letters, the
Visitor limit and a Song search that's down are Refusals.

Every Refusal has the same form, `{ "refusal": { "code", "values", "canRetry", "pasteInstead" } }`,
and no text: the boppin app picks its text by `code` (`appTooOld` is "Update boppin"), fills in
`values`, and shows one generic text for a code it doesn't know. `pasteInstead` names the
switched-on source music apps for the Paste box's "paste a … song link instead", or is null.

`saved/v1/bops/` holds one answer for each Refusal a paste to `POST /api/v1/bops` can end in, named by
its code (`not-a-source-music-app.json` is `notASourceMusicApp`). `canRetry` is true only for
`musicAppNotAnswering`, `lookFailed` and `pasteLimit`, the Visitor limit on pastes.

`saved/v1/paste/` holds a refusal of `POST /api/v1/paste` that can't be tried again and one that can:
`{ "error", "canRetry" }`, the message in the reader's language and whether the page draws Try again.

`saved/` is written by the Worker's tests and never edited by hand; `by-hand/` holds hand-written
answers, marked `"byHand"`: "Update boppin", a code no boppin app knows, and a Suggestion whose song
takes 20 s to bop, for a UI test's picture of a pick's wait, and a refusal held 3 s, for a recording of the
record going back to its rest. `libs/CLAUDE.md`
says how both work and how to rewrite the saved ones on purpose.
