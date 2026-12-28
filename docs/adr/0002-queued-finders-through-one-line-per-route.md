# 2. Queued finders run through one line per route, after the look's own finders

Decided 2026-11-23 in #79, on the research in #76 and the routes picked in #78.

## Context

Until now a look had two kinds of finder that shared no rules. The finders in `FINDERS`
(`worker/src/finders/real-links.ts`) run in the paste's request, after the answer. The MusicBrainz finder sits
outside that list: the bop store queues the ISRC at the look's end (`ASK_MUSICBRAINZ_FOR`), the
MusicBrainz line (`src/musicbrainz-line.ts`, since replaced by `worker/src/lines/line.ts`) sends it at most once a second, and the bop keeps one
wait slot for that one line.

The routes picked in #78 don't fit that:

- **YouTube Music's search finder is fuzzy and must run only once MusicBrainz has answered without
  a YouTube link**, because MusicBrainz's link is exact and a real link is never replaced.
- **It has a daily budget**: 100 official searches a day, then InnerTube as the fallback.
- **A second rate-limited route ends the pages' wait too early**: the first line's answer sends
  `done`, and the second line's links arrive after the pages stopped listening.
- **Later routes aren't single-call** (Anghami: search then details; QQ Music: a search plus a page
  per candidate), and every finder in the paste's request spends 2 of Cloudflare's 32 Worker
  invocations per request. A worst paste uses 13 to 14 today (#76).

## Decision

A finder is asked either **at once**, in the look, or it is **queued**: asked through a line once
the look's own finders have answered.

- **One finder list.** MusicBrainz becomes an entry in it, marked queued, with the Apps it is asked
  for. `ASK_MUSICBRAINZ_FOR` and the bop store's MusicBrainz special case go.
- **A queued finder can follow another.** YouTube Music's search finder follows the MusicBrainz
  finder: it is queued only when MusicBrainz's answer left YouTube Music without a real link.
- **One line class, one object per route** (`getByName("musicbrainz")`, `getByName("youtube")`).
  A line holds its route's waiting calls by bop ID, the gap between calls, the tries, and the
  day's budget. The YouTube line counts the day's 100 searches and switches to InnerTube after
  them. The call is made by the line's object, so it has a Durable Object's CPU allowance, not
  the 10 ms of a Worker invocation.
- **The bop waits for every route it was queued on.** The pages get `done` after the last answer,
  or when the wait runs out.
- **Finders asked at once stay in the paste's request.** With TIDAL's finder added, a worst paste
  uses about 18 of the 32. Any finder that would take the count near the limit is queued instead.

The Real link rule doesn't change: a real link, once found, is never replaced.

### Amended 2026-11-25 in #70: a line also serves waited calls

A paste without an ISRC asks a list of ISRC sources while the person waits (`worker/src/isrc-sources/isrc-sources.ts`),
and one of them, MusicBrainz's search by name, shares the MusicBrainz route and its one call a
second. So a line now has a second kind of call:

- **A waited call** (`Line.askFirst`): an ISRC source's call, made by the line's object, whose
  answer goes back to the caller instead of into a bop. It is keyed by nothing: the paste has no
  bop yet, so it is held in the object's memory, never in its tables, and dies with its caller.
- **It goes ahead of every waiting bop**, because a person waits for it and a bop's call doesn't.
  The background calls wait while any waited call is pending.
- **The gap still holds both ways**: a waited call waits for the gap after the line's last call,
  and the next call waits the gap after it. A waited call answered `503` (busy) is tried once more,
  the gap later.
- The paste gives up after its 3 s wait, but the call it started is still made and still counts.

Rejected: a line of its own for the search. It would have to share the route's spacing with the
MusicBrainz finder's line anyway, and two objects can't keep one gap between them without asking
each other on every call.

### Amended 2026-11-26 in #152: the App's own count can end the day's budget too

YouTube's day starts at midnight Pacific, the line's at midnight UTC, so YouTube can refuse a
search as `quotaExceeded` while the line's count still allows it. A finder's `ask` throws
`BudgetSpent` then, and the line gives the call back and asks `whenBudgetSpent` in the same turn:
for YouTube, one InnerTube call after the refused search.

Nothing remembers the refusal: until YouTube's day ends, each bop's turn makes one refused search
before InnerTube, and a search is made again as soon as YouTube allows.

Rejected: counting the line's day from midnight Pacific. It needs the offset with its daylight
saving, and it still misses searches YouTube counted that the line didn't make, such as a retry of
a call that timed out.

### Amended 2026-12-28 in #566: cooldown on `BudgetSpent` and fairness for waited calls

Two safeguards bound abuse and wasted upstream calls in `Line`:

- **10-minute `BudgetSpent` cooldown**: when a finder throws `BudgetSpent`, the line records a
  10-minute cooldown in its SQLite `cooldown` table and goes straight to `whenBudgetSpent` until the
  cooldown expires, then tries `ask` once more. This stops repeated refused searches during quota
  exhaustion while still recovering within 10 minutes of YouTube's quota reset.
- **Waited-call fairness cap (`MAX_WAITED_IN_A_ROW = 5`)**: after 5 waited calls (`askFirst`) run
  in a row while waiting bops are queued, the line yields to serve 1 waiting bop before the next
  waited call, so a continuous burst of pastes cannot starve background lookups indefinitely.

## Rejected

- **The MusicBrainz line calls YouTube's search itself when its answer has no link**, with the
  day's count in a D1 row. Less to build, but the search holds up the MusicBrainz line, the special
  case grows, and the next rate-limited route needs this refactor anyway.
- **An ISRC link may replace a fuzzy one.** Then the search finder could run at once. It changes
  the Real link rule, and it spends the day's 100 searches on songs MusicBrainz already has.
- **The bop's object runs the whole look from its alarm**, for a fresh invocation budget per look.
  It solves the 32 for any number of finders, but it moves every finder and the paste's wait for an
  ISRC, and the decided routes don't need it.

## What it costs

- A Durable Object class migration for the line.
- 4 Durable Object requests per queued call (enqueue, alarm, bop read, bop write), against Free's
  100,000 a day. A new song with both lines costs about 11, before any share page view.
- A link from a queued finder arrives seconds after the page shows, not with it.

## When to look again

- A tenth finder asked at once, or the paste's own invocation measured near 10 ms of CPU: then the
  rejected "the bop's object runs the look" is the next step.
- A re-check wave through two lines at full speed, which could use up the day's Durable Object
  requests (#76, pressure point 9).

## Not verified

That a line's object may spend more than 10 ms of CPU on one call on Workers Free. Cloudflare
documents 30 s per request for a Durable Object; #90 measures InnerTube's answer on a deployed
Worker before the fallback is built.

## Sources

- #76's write-up: [docs/finder-design-research.md](https://github.com/IIxauII/itsabop-private/blob/research/finder-design/docs/finder-design-research.md),
  and its [resolution](https://github.com/IIxauII/itsabop-private/issues/76#issuecomment-7103442210)
- #78's [resolution](https://github.com/IIxauII/itsabop-private/issues/78#issuecomment-7114112123)
