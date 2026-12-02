# Reading a paste's saved answers

The Refusals the Worker's app endpoints answer, for the boppin apps' tests. Every one has the same
form, `{ "refusal": { "code", "values", "canRetry", "pasteInstead" } }`, and no text: the boppin app
picks its text by `code` (`appTooOld` is "Update boppin"), fills in `values`, and shows one generic
text for a code it doesn't know. `pasteInstead` names the switched-on source music apps for the Paste
box's "paste a … song link instead", or is null.

`saved/v1/bops/` holds one answer for each Refusal a paste to `POST /api/v1/bops` can end in, named by
its code (`not-a-source-music-app.json` is `notASourceMusicApp`). `canRetry` is true only for
`musicAppNotAnswering` and `lookFailed`.

`saved/` is written by the Worker's tests and never edited by hand; `by-hand/` holds hand-written
answers, marked `"byHand"`: "Update boppin" and a code no boppin app knows. "Saved answers" in the
root `CLAUDE.md` says how both work and how to rewrite the saved ones on purpose.
