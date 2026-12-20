import { expect } from "vitest";
import type { LiveLink } from "@boppin/bop";
import autoOpen from "@boppin/bop/cases/auto-open.json";
import boppinLinkAddresses from "@boppin/bop/cases/boppin-link-addresses.json";
import covers from "@boppin/bop/cases/covers.json";
import liveLinks from "@boppin/bop/cases/live-links.json";
import readingABop from "@boppin/bop/cases/reading-a-bop.json";
import readingALiveLinksMessage from "@boppin/bop/cases/reading-a-live-links-message.json";
import songLine from "@boppin/bop/cases/song-line.json";
import { BOP_PAGE_RULES, type ButtonShows } from "../../src/rules/bop-page-rules";
import { bopPageOptions, songLine as writeSongLine } from "../../src/pages/bop-page";
import { COVER_RULES } from "../../src/rules/cover-rules";
import { readBop, readLiveMessage } from "../../src/rules/read-answers";
import { bopPageDecision } from "../../src/rules/saved-music-app";
import { DEEZER_TRACK, BOP_WITH_DEEZERS_REAL_LINK, shownPage } from "../bops";
import { ORIGIN, readerOf } from "../requests";
import { type DeepReadonly, quoted, eachCase, oneOf, ruleFile } from "./rule-case";

type Away = { readonly leftAtS: number; readonly backAtS: number } | null;
const ms = (seconds: number | null): number | null => (seconds === null ? null : seconds * 1000);
const awayFor = (away: Away): string => (away === null ? "" : `, away from ${away.leftAtS} s to ${away.backAtS} s`);

eachCase(
  "Auto-open (auto-open.json)",
  ruleFile(autoOpen),
  ({ savedMusicApp, who, linkFor, link, foundAtS, away, then }) =>
    `Saved music app ${savedMusicApp ?? "none"}, ${who}, ${link} link for ${linkFor} found at ${foundAtS} s${awayFor(away)} → ${then}`,
  ({ savedMusicApp, who, linkFor, link, foundAtS, away, then }) => {
    // A link found as the person comes back reached the page while they were away, so it counts from when they left.
    const reachedAtS = away !== null && foundAtS === away.backAtS ? away.leftAtS : foundAtS;
    const takenAt = BOP_PAGE_RULES.takesAt(reachedAtS * 1000, ms(away?.leftAtS ?? null), ms(away?.backAtS ?? null));
    const opens =
      takenAt !== null &&
      BOP_PAGE_RULES.autoOpens(
        { savedMusicApp, maker: who === "Maker" },
        { musicApp: linkFor, real: link === "real" },
        takenAt,
      );
    expect(opens ? "auto-open" : "show the bop page").toBe(then);
  },
);

eachCase(
  "the boppin link addresses (boppin-link-addresses.json)",
  ruleFile(boppinLinkAddresses),
  ({ address, is }) => `${address} → ${is}`,
  ({ address, is }) => {
    const reader = readerOf({
      headers: { Cookie: "saved-music-app=deezer", "User-Agent": "Mozilla/5.0 (Macintosh) Safari/604.1" },
    });
    const decision = bopPageDecision(reader, new URL(address), BOP_WITH_DEEZERS_REAL_LINK);
    const autoOpens = "redirect" in decision && decision.redirect === DEEZER_TRACK;
    const kind = oneOf(["claimed", "claimed without Auto-open", "opened without Auto-open"], is);
    expect(autoOpens).toBe(kind === "claimed");
  },
);

function listens(looking: boolean): boolean {
  const url = new URL(`/s/${BOP_WITH_DEEZERS_REAL_LINK.recording.id}?show=1`, ORIGIN);
  const savedMusicAppView = shownPage(bopPageDecision(readerOf(), url, BOP_WITH_DEEZERS_REAL_LINK));
  const { data } = bopPageOptions(BOP_WITH_DEEZERS_REAL_LINK, {
    origin: ORIGIN,
    language: "en",
    country: null,
    savedMusicAppView,
    looking,
  });
  return data?.["live"] !== undefined;
}

const linksIn = (message: unknown): readonly LiveLink[] => {
  const read = readLiveMessage(JSON.stringify(message));
  return read === null || read.type === "done" ? [] : read.links;
};

type LiveLinksCase = Omit<(typeof liveLinks.cases)[number], "builds">;

const liveLinksSay = (one: DeepReadonly<LiveLinksCase>): string =>
  [
    `${one.looking ? "" : "no look running, "}${one.musicApp} shows ${one.shows}`,
    one.sentAtS === null ? "nothing sent" : `${one.url} sent in a ${one.type} message at ${one.sentAtS} s`,
    `done ${one.doneAtS === null ? "never" : `at ${one.doneAtS} s`}${awayFor(one.away)}`,
    ...(one.away === null
      ? []
      : [`the socket ${one.away.socketClosesAtS === null ? "stays open" : `closes at ${one.away.socketClosesAtS} s`}`]),
    ...(one.answeredAtS === null ? [] : [`answered at ${one.answeredAtS} s`]),
  ].join(", ") +
  ` → ${one.then}, ${one.stopsListeningAtS === null ? "never listens" : `stops listening at ${one.stopsListeningAtS} s`}`;

function linkReaches(
  { musicApp, type, url, sentAtS, away, answeredAtS }: DeepReadonly<LiveLinksCase>,
  asksAt: number | null,
): { readonly links: readonly LiveLink[]; readonly at: number } | null {
  if (sentAtS === null) return null;
  const link = { id: musicApp, url };
  const closesAtS = away?.socketClosesAtS ?? null;
  const missed = away !== null && closesAtS !== null && sentAtS >= closesAtS && sentAtS < away.backAtS;
  if (!missed) return { links: linksIn({ type, links: [link] }), at: sentAtS * 1000 };
  return asksAt === null ? null : { links: [link], at: answeredAtS! * 1000 };
}

eachCase(
  "Live links (live-links.json)",
  ruleFile(liveLinks),
  liveLinksSay,
  // boppin.de counts from when the page starts loading, so a case's `shownAtS` changes nothing here.
  (one) => {
    const { looking, shows, doneAtS, away, asksAtS, then, stopsListeningAtS } = one;
    const listening = listens(looking);
    const doneAt = ms(doneAtS);
    const button = oneOf<ButtonShows>(["search link", "real link", "no button"], shows);
    const backAt = ms(away?.backAtS ?? null);
    const asksAt = listening && backAt !== null && BOP_PAGE_RULES.asksOnComingBack(backAt, doneAt) ? backAt : null;
    const reaches = listening ? linkReaches(one, asksAt) : null;
    const replaced =
      reaches !== null && reaches.links.some((sent) => BOP_PAGE_RULES.replaces(sent, reaches.at, doneAt, () => button));
    expect({
      then: replaced ? "real link" : "unchanged",
      asksAtS: asksAt === null ? null : asksAt / 1000,
      stopsListeningAtS: listening ? BOP_PAGE_RULES.stopsListeningAt(doneAt) / 1000 : null,
    }).toEqual({ then, asksAtS, stopsListeningAtS });
  },
);

eachCase(
  "reading a bop (reading-a-bop.json)",
  ruleFile(readingABop),
  ({ has, then }) => `${has} → ${then}`,
  ({ answer, then, reads, album, cover }) => {
    const read = readBop(JSON.stringify(answer));
    expect(
      "bop" in read
        ? {
            then: "the bop",
            reads: read.bop.musicApps.map(({ id }) => id),
            album: read.bop.album,
            cover: read.bop.cover,
          }
        : { then: read.refusal.code, reads: null, album: null, cover: null },
    ).toEqual({ then, reads, album, cover });
  },
);

eachCase(
  "reading a Live links message (reading-a-live-links-message.json)",
  ruleFile(readingALiveLinksMessage),
  ({ has, reads }) => `${has} → ${quoted(reads)}`,
  ({ messages, reads, listening }) => {
    const shown: Record<string, ButtonShows> = { deezer: "search link", tidal: "search link" };
    for (const message of messages)
      for (const link of linksIn(message))
        if (BOP_PAGE_RULES.replaces(link, 0, null, (id) => shown[id] ?? "no button")) shown[link.id] = "real link";
    expect(Object.keys(shown).filter((id) => shown[id] === "real link")).toEqual(reads);
    expect(messages.every((message) => readLiveMessage(JSON.stringify(message))?.type !== "done")).toBe(listening);
  },
);

eachCase(
  "the covers (covers.json)",
  ruleFile(covers),
  ({ for: place, address, then, atS, shows, tries }) =>
    `${place}${address ? "" : " with no address"}${then.map(({ atS: at, comes }) => `, ${comes} at ${at} s`).join("")}, at ${atS} s → ${shows}, ${tries} tries`,
  ({ for: place, address, then, atS, shows, tries }) => {
    let cover = COVER_RULES.start(oneOf(["Suggestion", "sleeve"], place), address);
    for (const { atS: at, comes } of then) {
      cover = COVER_RULES.clock(cover, at * 1000);
      cover = comes === "a failure" ? COVER_RULES.failed(cover, at * 1000) : COVER_RULES.loaded(cover);
    }
    cover = COVER_RULES.clock(cover, atS * 1000);
    expect({ shows: cover.shows, tries: cover.tries }).toEqual({ shows, tries });
  },
);

eachCase(
  "the song in one line (song-line.json)",
  ruleFile(songLine),
  ({ title, artist, line }) => `${quoted(title)} by ${quoted(artist)} → ${quoted(line)}`,
  ({ title, artist, line }) => {
    expect(writeSongLine(title, artist)).toBe(line);
  },
);
