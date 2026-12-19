# 4. Each answer has one strict schema

Decided 2026-12-18 in #486, for #505 (boppin.de and its Worker on Hono 5); first built in #513.

## Context

The shape of each answer the boppin apps get was written by hand three times, in TypeScript, Swift and
Kotlin. Only the saved answers showed a difference, and only in tests. The boppin apps read leniently:
a malformed link cost that link alone, so a fault of ours could stay unseen.

## Decision

- **An answer's shape is written once, as a Valibot schema** in its subject's library
  (`libs/<subject>/src/answers.ts`), beside its saved answers. The TypeScript type comes from it, and the
  boppin apps' Swift and Kotlin types are generated from it (#514). A new version of an endpoint gets a
  schema beside the old one.
- **Reading is strict**: one malformed link, cover or Refusal value makes the whole answer unreadable, on
  purpose, and the reader shows `musicAppNotAnswering`. The boppin apps read so from #515 on, and boppin.de
  once it calls the same endpoints. Installed boppin apps stay lenient. A Live links message with a malformed
  link is skipped whole, and listening goes on. The iOS boppin app holds a bop's
  links, its short link and covers as `URL`, so text that is no address is malformed there too, though the
  schemas take any text.
- **What stays open**, so an older page or boppin app still reads a newer answer: unknown fields are passed
  by, and music app ids, Refusal codes and each `kind` (of a Suggestions answer, and of what a Refusal says
  to paste instead) are plain text. A missing `album` or `cover` reads as none.
- **The Worker checks each answer as it sends it.** One that doesn't fit is logged as an error and still
  sent, as an installed boppin app may read it. The entry names the endpoint and the field, never the value
  and never Valibot's message, which can quote it: a value can be what a person typed.
- **boppin.de's own endpoints have no schema**, as they go when it moves to the boppin apps'.

## Rejected

- **Lenient reading**: each build needs its own code for what may be dropped, and a fault hides.
- **Readers kept by hand** in Swift and Kotlin: the shape stays written three times.
- **Zod**: 26 KB gzipped in the browser and about 20 ms to load, against Valibot's 1.5 KB and 1 to 2 ms, as
  measured in #480. Zod Mini is 5.3 KB.

## What it costs

- A fault of ours in one link hides the whole song until it is fixed.
- Valibot has a smaller community than Zod, and one maintainer does most of the work.
