# 1. Each bop lives in its own Durable Object, with D1 as the index

Decided 2026-11-21 in #61 and #64, on the research in #62 and the deployed measurements in #63.

## Context

Until #64, D1 held every bop: a `recording` row per bop and a `provider_link` row per real link,
with `UNIQUE (isrc)` keeping one bop per song. KV (`LINKS`) mapped each pasted link to a share ID.

#55 (show the share page as soon as the song is known) needs a place per bop that can hold the
share pages' sockets, push each real link as a finder finds it, and lock a bop so only one look
runs at a time. KV's 1,000 writes a day were also the tightest Free limit: about 1,000 new pastes a
day.

## Decision

Each bop lives in a SQLite-backed Durable Object of its own, `BopObject` (`worker/src/bops/bop-object.ts`),
named by its share ID. It holds a one-row `bop` table (the song's details, `created_at`,
`checked_at`) and a `link` table (one real link per App). Opening a share page goes straight to
the bop's object, with no D1 read.

D1 keeps only the ways in (migration `0002_bop_objects.sql`): ISRC, track and pasted link → bop ID.
A new paste claims its ISRC row first (`INSERT … ON CONFLICT (isrc) DO NOTHING`, then reads back
whose it is) and then calls that bop's object, which makes the bop if it holds none or joins it.
So two pastes of one song still make one bop, in either order. The track and pasted-link rows are
written after the object and are shortcuts: if one is lost, the next paste falls through to the
ISRC.

KV is gone. The bops that existed before were deleted, not moved: there were no real users yet.

The bop rules stay in the bop store (`worker/src/bops/bop-store.ts`), those that need nothing but the bop in
`worker/src/bops/bop-rules.ts`. The object only keeps the rows (`worker/src/bops/bop-rows.ts`), and runs each write in one
transaction.

One number sits outside it: the look lock's length (`LOOK_LOCK_MS`), exported from `libs/bop/src/live-links.ts` with
its value from `liveLinksFor` in `libs/look/src/rules.ts`, because the bop page listens for exactly that long and
page code can't import the bop store, which pulls in `cloudflare:workers` through `worker/src/bops/bop-object.ts`. The rule
that uses the number (`lookLock`) stays in the bop store.

## Rejected: D1 as the store, Durable Objects for coordination

This keeps the bops in D1 and adds an object per bop only for the sockets and the push. It passed
the same race and lock tests in #62's probe and would have needed no data migration. It was
rejected for two reasons:

- **Two homes for one link.** A finder would write each real link to D1, then call the bop's
  object to announce it. A share page that connects late would get its snapshot from the object,
  which then has to read D1 back or keep a copy. With the object as the bop's only home, writing a
  link and pushing it is one call, and the snapshot comes from the object's own storage.
- **Less Free headroom.** A new song costs about 22 D1 rows written plus 1 KV write, against about 9
  rows in the chosen design. KV binds first, at about 1,000 new songs a day, or about 4,200 with the
  pasted links moved into D1. The chosen design's first limit is Durable Object requests, at about
  9,100 new songs a day (#62, confirmed on a deployed Worker in #63).

What the choice gives up: ad-hoc SQL across every bop's details and links. Only the index is in D1.

## Storage ceiling

A bop's object is mostly its two tables' pages, not its data. Measured locally in
`worker/test/bops/bop-store.test.ts` ("stores a bop with real details and a link for every App in under 24 KB"):
a bop with 11 links stores **12,288 bytes** (12 KB), as it did with 7, 9 and 10. The same bop with plain tables stores 20 KB, which is why both tables
are `WITHOUT ROWID`.

Deployed, #63 measured 24 KB for an object with plain tables, 4 KB more than the same tables
locally. So a deployed bop is likely about **16 KB** (inferred, not measured on Cloudflare).

Workers Free allows 5 GB of Durable Object storage per account
([limits](https://developers.cloudflare.com/durable-objects/platform/limits/),
[pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)). The FAQ's 1 GB on
Free is a cap per object, not per account. 5 GB ÷ 16 KB is about **327,000 bops**. Since launch,
boppin has gained 3 to 4 bops a day (#63), so the ceiling is far off, but it exists, and a move to
Workers Paid lifts it.

Reading an ID that has no bop creates no tables, so a visit to a made-up share link stores nothing
and doesn't count against the ceiling.

## Sources

- #62's write-up: [docs/architecture-research.md](https://github.com/IIxauII/itsabop-private/blob/research/free-plan-architecture/docs/architecture-research.md),
  and its [resolution](https://github.com/IIxauII/itsabop-private/issues/62#issuecomment-7059625819)
- #63's [deployed results](https://github.com/IIxauII/itsabop-private/issues/63#issuecomment-7060905311)
