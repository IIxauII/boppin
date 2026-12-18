import { expect } from "vitest";
import autoOpen from "@boppin/bop/cases/auto-open.json";
import boppinLinkAddresses from "@boppin/bop/cases/boppin-link-addresses.json";
import covers from "@boppin/bop/cases/covers.json";
import liveLinks from "@boppin/bop/cases/live-links.json";
import songLine from "@boppin/bop/cases/song-line.json";
import { BOP_PAGE_RULES, type ButtonShows } from "../../src/bop-page-rules";
import { songLine as writeSongLine } from "../../src/bop-page";
import { COVER_RULES, type Cover, type CoverFor } from "../../src/cover-rules";
import { bopPageDecision } from "../../src/saved-music-app";
import { DEEZER_TRACK, BOP_WITH_DEEZERS_REAL_LINK } from "../bops";
import { quoted, eachCase, type Rule } from "./rule-case";

type Away = { leftAtS: number; backAtS: number } | null;
const ms = (seconds: number | null): number | null => (seconds === null ? null : seconds * 1000);
const awayFor = (away: Away): string => (away === null ? "" : `, away from ${away.leftAtS} s to ${away.backAtS} s`);

// An entry whose link is taken as the person comes back reached the page while they were away: here as they left.
eachCase(
  "Auto-open (auto-open.json)",
  autoOpen as Rule<{
    savedMusicApp: string | null;
    who: "Receiver" | "Maker";
    linkFor: string;
    link: "real" | "search";
    foundAtS: number;
    away: Away;
    then: "auto-open" | "show the bop page";
  }>,
  ({ savedMusicApp, who, linkFor, link, foundAtS, away, then }) =>
    `Saved music app ${savedMusicApp ?? "none"}, ${who}, ${link} link for ${linkFor} found at ${foundAtS} s${awayFor(away)} → ${then}`,
  ({ savedMusicApp, who, linkFor, link, foundAtS, away, then }) => {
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

// boppin.de runs the cases of a bop page's address: a claimed one may Auto-open, as in the boppin app.
eachCase(
  "the boppin link addresses (boppin-link-addresses.json)",
  boppinLinkAddresses as Rule<{ address: string; is: "claimed" | "opened without Auto-open" | "left to the browser" }>,
  ({ address, is }) => `${address} → ${is}`,
  ({ address, is }) => {
    const request = new Request(address, {
      headers: { Cookie: "saved-music-app=deezer", "User-Agent": "Mozilla/5.0 (Macintosh) Safari/604.1" },
    });
    const decision = bopPageDecision(request, new URL(request.url), BOP_WITH_DEEZERS_REAL_LINK);
    const autoOpens = decision instanceof Response && decision.headers.get("Location") === DEEZER_TRACK;
    expect(autoOpens ? "claimed" : "opened without Auto-open").toBe(is);
  },
);

eachCase(
  "Live links (live-links.json)",
  liveLinks as Rule<{
    musicApp: string;
    shows: ButtonShows;
    type: string;
    url: string;
    sentAtS: number | null;
    doneAtS: number | null;
    shownAtS: number;
    away: (Away & { socket: "closes" | "stays open" }) | null;
    asksAtS: number | null;
    answeredAtS: number | null;
    then: "real link" | "unchanged";
    stopsListeningAtS: number;
  }>,
  ({ musicApp, shows, type, url, sentAtS, doneAtS, away, answeredAtS, then, stopsListeningAtS }) =>
    `${musicApp} shows ${shows}, ${sentAtS === null ? "nothing sent" : `${url} sent in a ${type} message at ${sentAtS} s`}, done ${doneAtS === null ? "never" : `at ${doneAtS} s`}${awayFor(away)}${away === null ? "" : `, the socket ${away.socket}`}${answeredAtS === null ? "" : `, answered at ${answeredAtS} s`} → ${then}, stops listening at ${stopsListeningAtS} s`,
  // boppin.de counts from when the page starts loading, so when it showed changes nothing here.
  ({ musicApp, shows, type, url, sentAtS, doneAtS, away, asksAtS, answeredAtS, then, stopsListeningAtS }) => {
    const doneAt = ms(doneAtS);
    const asksAt =
      away !== null && BOP_PAGE_RULES.asksOnComingBack(away.backAtS * 1000, doneAt) ? away.backAtS * 1000 : null;
    const link = { musicApp, url };
    const missed =
      away !== null &&
      away.socket === "closes" &&
      sentAtS !== null &&
      sentAtS >= away.leftAtS &&
      sentAtS < away.backAtS;
    const reaches: { links: unknown[]; at: number } | null =
      sentAtS === null
        ? null
        : missed
          ? asksAt === null
            ? null
            : { links: [link], at: answeredAtS! * 1000 }
          : { links: BOP_PAGE_RULES.linksIn({ type, links: [link] }), at: sentAtS * 1000 };
    const replaced =
      reaches !== null && reaches.links.some((sent) => BOP_PAGE_RULES.replaces(sent, reaches.at, doneAt, () => shows));
    expect({
      then: replaced ? "real link" : "unchanged",
      asksAtS: asksAt === null ? null : asksAt / 1000,
      stopsListeningAtS: BOP_PAGE_RULES.stopsListeningAt(doneAt) / 1000,
    }).toEqual({
      then,
      asksAtS,
      stopsListeningAtS,
    });
  },
);

eachCase(
  "the covers (covers.json)",
  covers as Rule<{
    for: CoverFor;
    address: boolean;
    then: { atS: number; comes: "a failure" | "the cover" }[];
    atS: number;
    shows: Cover["shows"];
    tries: number;
  }>,
  ({ for: place, address, then, atS, shows, tries }) =>
    `${place}${address ? "" : " with no address"}${then.map(({ atS: at, comes }) => `, ${comes} at ${at} s`).join("")}, at ${atS} s → ${shows}, ${tries} tries`,
  ({ for: place, address, then, atS, shows, tries }) => {
    let cover = COVER_RULES.start(place, address);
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
  songLine as Rule<{ title: string; artist: string; line: string }>,
  ({ title, artist, line }) => `${quoted(title)} by ${quoted(artist)} → ${quoted(line)}`,
  ({ title, artist, line }) => {
    expect(writeSongLine(title, artist)).toBe(line);
  },
);
