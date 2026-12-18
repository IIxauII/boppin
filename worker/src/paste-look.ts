/** What a paste does before its answer: the bop that already holds the song, or a new one, as `Looks` promises it. */
import type { Bop, MusicAppLink } from "@boppin/bop";
import { CATALOG, musicAppName } from "@boppin/catalog";
import { Refusal, notALink, notASourceMusicApp, parseLink, refused, type TrackRef } from "@boppin/paste";
import { askIsrcSources } from "./isrc-sources";
import { musicAppNotAnswering } from "./lib/errors";
import type { Outcome } from "./look-steps";
import type { LookOutcome, LooksOptions, Pasted } from "./looks";
import { findRealLinks, pasteFinders, type RealLinks } from "./real-links";
import type { TrackMeta } from "./types";

/** `nextLook` names the look to run after the answer, its lock already taken. */
type PastedBop = Pick<Pasted, "bop" | "cached"> & { readonly nextLook: LookOutcome | null };

export async function pasteWith(input: string, ownHost: string | undefined, options: LooksOptions): Promise<PastedBop> {
  const parsed = convertible(input, ownHost, options);
  // A share ID is random, so a missing one has nothing to look up.
  if (parsed.kind === "bop") {
    const bop = await options.store.find({ id: parsed.id });
    if (bop === null) throw refused("noSuchBop");
    return reuse(bop, options);
  }
  const read = parsed.kind === "isrc" ? await readIsrc(parsed.isrc, options) : await readLink(parsed, options);
  if (read.kind === "known") return reuse(read.bop, options);
  const { track, pastedLinks } = read;
  // An earlier bop pasted from another music app may already link to this track.
  const linked = await options.store.find({ track: { musicApp: track.musicApp, trackId: track.id } }, pastedLinks);
  return linked === null ? record(read, options) : reuse(linked, options);
}

type Convertible = Exclude<ReturnType<typeof parseLink>, { readonly kind: "words" }>;

function convertible(input: string, ownHost: string | undefined, options: LooksOptions): Convertible {
  const parsed = parseLink(input, ownHost);
  if (parsed.kind === "words") throw notALink();
  if (
    (parsed.kind === "track" || parsed.kind === "short") &&
    !options.sourceMusicApps.some((musicApp) => musicApp.id === parsed.musicApp)
  ) {
    throw notASourceMusicApp(musicAppName(parsed.musicApp));
  }
  return parsed;
}

interface SourceFound {
  readonly meta: TrackMeta;
  readonly link: MusicAppLink;
}

/** The track a paste names, with no bop known by what was pasted. */
interface NewTrack {
  readonly kind: "new";
  readonly track: TrackRef;
  /** Null until the source music app is asked; a pasted ISRC's answer already holds it. */
  readonly source: SourceFound | null;
  readonly pastedIsrc: string | null;
  readonly pastedLinks: readonly string[];
}

type ReadPaste = NewTrack | { readonly kind: "known"; readonly bop: Bop };

async function readIsrc(isrc: string, { store, steps }: LooksOptions): Promise<ReadPaste> {
  const bop = await store.find({ isrcs: [isrc] });
  if (bop !== null) return { kind: "known", bop };
  const onDeezer = await steps.isrc(isrc);
  if (!onDeezer.ok) throw failure(onDeezer);
  const { track, meta, link } = onDeezer;
  return { kind: "new", track, source: { meta, link }, pastedIsrc: isrc, pastedLinks: [track.canonical] };
}

async function readLink(
  link: Extract<Convertible, { readonly kind: "track" | "short" }>,
  { store, steps }: LooksOptions,
): Promise<ReadPaste> {
  const bop = await store.find({ pastedLink: link.canonical });
  if (bop !== null) return { kind: "known", bop };
  if (link.kind === "track")
    return { kind: "new", track: link, source: null, pastedIsrc: null, pastedLinks: [link.canonical] };

  const expanded = await steps.expand(link);
  if (!expanded.ok) throw failure(expanded);
  const { track } = expanded;
  const pastedLinks = [link.canonical, track.canonical];
  const viaTarget = await store.find({ pastedLink: track.canonical }, pastedLinks);
  if (viaTarget !== null) return { kind: "known", bop: viaTarget };
  return { kind: "new", track, source: null, pastedIsrc: null, pastedLinks };
}

async function reuse(bop: Bop, options: LooksOptions): Promise<PastedBop> {
  const due = options.store.isDue(bop) && (await options.store.startLook(bop.recording.id));
  return { bop, cached: true, nextLook: due ? "rechecked" : null };
}

async function record(pasted: NewTrack, options: LooksOptions): Promise<PastedBop> {
  const { track, pastedIsrc, pastedLinks } = pasted;
  const source = pasted.source ?? (await sourceOf(track, options));
  const kept = await isrcsOf(track, source.meta, pastedIsrc, options);
  if (!makesBop(source.meta, kept)) throw kept.musicAppFailed ? musicAppNotAnswering() : refused("songNotFound");
  const { isrcs, found } = kept;

  // A look that failed, or that had only a title to go on, is repeated sooner than a clean miss.
  const recorded = await options.steps.recordPaste({
    source: { meta: source.meta, link: source.link },
    links: found.links,
    details: found.details,
    isrcs,
    failed: found.failed || source.meta.artist.length === 0,
    pastedLinks,
  });

  options.log({
    event: recorded.joined ? "joined" : "made",
    id: recorded.bop.recording.id,
    source: track.musicApp,
    isrc: recorded.bop.recording.isrc,
    matches: Object.fromEntries(recorded.bop.links.map((link) => [link.musicApp, link.match])),
  });
  return {
    bop: recorded.bop,
    cached: false,
    nextLook: recorded.startedLook ? (recorded.joined ? "rechecked" : "looked") : null,
  };
}

async function sourceOf(track: TrackRef, options: LooksOptions): Promise<SourceFound> {
  const looked = await options.steps.source(track);
  if (!looked.ok) throw failure(looked);
  return looked;
}

/**
 * The ISRC is what keeps one bop per song. A new bop can't be made from details it may not keep:
 * it needs a finder's title (bopDetails).
 */
function makesBop(meta: TrackMeta, { isrcs, found, known }: PasteIsrcs): boolean {
  const withoutDetails = meta.notKept === true && !known && found.details.title === undefined;
  return isrcs.length > 0 && !withoutDetails;
}

interface PasteIsrcs {
  /** In source order: the bop shows the first. */
  readonly isrcs: readonly string[];
  /** What the paste found before its answer, beside the source music app's own details. */
  readonly found: RealLinks;
  /** True when a stored bop holds the source music app's ISRC, so no finder was asked. */
  readonly known: boolean;
  /** True when no ISRC was found because a music app failed. */
  readonly musicAppFailed: boolean;
}

/**
 * A bop that already holds the source music app's ISRC is joined without waiting for a finder: what the
 * bop is missing is looked for after the answer, and only when it is due. A pasted ISRC was looked
 * up before Deezer was asked. Without an ISRC from the source music app, the ISRC sources are asked.
 */
async function isrcsOf(
  track: TrackRef,
  meta: TrackMeta,
  pastedIsrc: string | null,
  options: LooksOptions,
): Promise<PasteIsrcs> {
  if (meta.isrc === null) {
    const chain = await askIsrcSources(
      { track, details: meta },
      options.isrcSources,
      (source, ask) => options.steps.findIsrcs(source, ask),
      options.isrcWaitMs,
    );
    if (chain.ranOut) options.log({ event: "isrc_wait_ran_out", source: track.musicApp });
    return { isrcs: chain.isrcs, found: chain, known: false, musicAppFailed: chain.musicAppFailed };
  }
  const isrcs = [meta.isrc];
  const known = pastedIsrc !== meta.isrc && (await options.store.find({ isrcs })) !== null;
  const missing = CATALOG.map((musicApp) => musicApp.id).filter((musicApp) => musicApp !== track.musicApp);
  // No finder can fail the paste: a miss leaves the search link.
  const found = known
    ? NOTHING_FOUND
    : await findRealLinks(
        meta,
        missing,
        (finder, details) => options.steps.findLinks(finder, details),
        pasteFinders(options.finders),
      );
  return { isrcs, found, known, musicAppFailed: found.failed };
}

const NOTHING_FOUND: RealLinks = { links: [], details: {}, failed: false };

function failure(outcome: Extract<Outcome<unknown>, { ok: false }>): Error {
  return outcome.refused === null ? new Error(outcome.error) : new Refusal(outcome.refused);
}
