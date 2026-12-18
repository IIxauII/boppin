import { appleFinder, type AppleLook } from "./music-apps/apple";
import { bandcampFinder } from "./music-apps/bandcamp";
import { onMusicAppHost, type MusicAppId } from "@boppin/catalog";
import { deezerFinder, type DeezerLook } from "./music-apps/deezer";
import { musicBrainzFinder } from "./music-apps/musicbrainz";
import { qqMusicFinder } from "./music-apps/qqmusic";
import { tidalFinder, type TidalLook } from "./music-apps/tidal";
import { youTubeFinder } from "./music-apps/youtube";
import type { NeedsSecrets, SecretValues } from "./secrets";
import type { MatchKind, MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "./types";

/** A missing, null or empty value is not known. */
export type FoundDetails = Partial<
  Pick<TrackMeta, "isrc" | "title" | "artist" | "album" | "durationMs" | "artworkUrl">
>;

export interface LinksFound {
  readonly links: readonly MusicAppLink[];
  readonly details: FoundDetails;
  /** True when a music app failed, as opposed to answering "no match": worth asking again soon. */
  readonly failed: boolean;
  readonly calls: number;
}

/** It carries no count: the paste counts each step's `calls` as it answers. */
export type RealLinks = Omit<LinksFound, "calls">;

/** What the scheduler needs to know of a finder to decide whether to ask it. */
export interface FinderPlan {
  readonly name: string;
  readonly musicApps: readonly MusicAppId[];
  readonly canRun: (details: TrackMeta) => boolean;
}

/** Asked at once, in the look. */
export interface Finder extends FinderPlan, NeedsSecrets {
  /** Throws when the music app fails; `findLinks` turns that into a failed result. */
  readonly find: (details: TrackMeta, tools: FinderTools) => Promise<Pick<LinksFound, "links" | "details">>;
}

/**
 * Asked through its line (`src/line.ts`) once the look's own finders have answered, for a bop that
 * one of `musicApps` still has no real link for. Why: ADR 2.
 */
export interface QueuedFinder extends FinderPlan, NeedsSecrets {
  readonly queued: {
    /** The least time between two calls of its line. */
    readonly gapMs: number;
    /** A call that fails goes back to the end of the line, this many times in all. */
    readonly tries: number;
    /** `ask` is called at most this often in a UTC day, every try counted. */
    readonly perDay?: number;
    /** A bop it answered for this recently isn't asked about again. */
    readonly askAgainAfterMs?: number;
    /**
     * The name of the queued finder it follows: it is queued once that one has answered, and only
     * while one of its own `musicApps` is still without a real link. Not when that one failed, whose
     * answer is then unknown.
     */
    readonly follows?: string;
  };
  /**
   * Throws when the call fails; throws `NotAnswered` (`src/lib/errors.ts`) when the music app refused it
   * for a reason that isn't the song's, and `BudgetSpent` when that reason is the music app's own count
   * of the day. `secrets` are the finder's own, by the names it gave.
   */
  readonly ask: (details: TrackMeta, fetcher: Fetcher, secrets: SecretValues) => Promise<readonly MusicAppLink[]>;
  /**
   * Asked in `ask`'s place once the day's budget is spent, or right after an `ask` that threw
   * `BudgetSpent`. Without it, or when it throws `NotAnswered`, the turn counts as no call made,
   * and the bop is asked again on its next look.
   */
  readonly whenBudgetSpent?: (
    details: TrackMeta,
    fetcher: Fetcher,
    secrets: SecretValues,
  ) => Promise<readonly MusicAppLink[]>;
}

export type AnyFinder = Finder | QueuedFinder;

/** Requests through `deezer`, `apple` and `fetcher` are counted. */
export interface FinderTools {
  readonly deezer: DeezerLook;
  readonly apple: AppleLook;
  readonly tidal: TidalLook;
  readonly fetcher: Fetcher;
  /** The finder's own, by the names it gave. */
  readonly secrets: SecretValues;
}

export function foundNothing(failed: boolean): LinksFound {
  return { links: [], details: {}, failed, calls: 0 };
}

/**
 * Every finder boppin has, each defined in the module of the place it asks. Nothing runs from this
 * list as it is: each `env` gives its own, through `switchedOn` (`src/secrets.ts`), without the
 * finders whose secrets aren't set.
 *
 * Order matters among the ones asked at once: an earlier finder's details win over a later one's,
 * and its link wins a tie.
 */
export const FINDERS: readonly AnyFinder[] = [
  deezerFinder,
  appleFinder,
  tidalFinder,
  musicBrainzFinder,
  youTubeFinder,
  qqMusicFinder,
  bandcampFinder,
];

export function queuedFinders(finders: readonly AnyFinder[]): QueuedFinder[] {
  return finders.filter((finder): finder is QueuedFinder => "queued" in finder);
}

export function findersAtOnce(finders: readonly AnyFinder[]): Finder[] {
  return finders.filter((finder): finder is Finder => !("queued" in finder));
}

/**
 * Only the music apps of the finders that are switched on make a look start or a bop due. A search link
 * for any other music app is swapped only when a finder asked for one of these happens to have its link.
 */
export function coveredMusicApps(finders: readonly AnyFinder[]): Set<MusicAppId> {
  return new Set(finders.flatMap((finder) => finder.musicApps));
}

/**
 * The finders a paste whose source music app gave the ISRC waits for before it answers: Deezer's gives
 * the details a TIDAL paste can't keep. A paste without an ISRC asks the ISRC sources instead
 * (`src/isrc-sources.ts`). Every other finder asked at once runs after the answer.
 */
export function pasteFinders(finders: readonly AnyFinder[]): Finder[] {
  return findersAtOnce(finders).filter((finder) => finder.name === "deezer");
}

export type FindLinks = (finder: string, details: TrackMeta) => Promise<LinksFound>;

/** Gets the links that are final so far; whatever it throws, the scheduler goes on. */
export type OnFound = (links: readonly MusicAppLink[]) => Promise<void>;

/**
 * Every finder that covers a `missing` music app and can run on the details known so far is asked at once;
 * each answer that adds details lets the waiting finders try again, and one that never can run is
 * skipped. Answers merge in the finder list's order.
 *
 * `details` are the song's own and win over any found; the result's `details` are only the found ones.
 *
 * A music app's link goes to `onFound` as soon as every finder covering that music app has answered, so it is
 * already the one the result holds.
 */
export async function findRealLinks(
  details: TrackMeta,
  missing: readonly MusicAppId[],
  findLinks: FindLinks,
  finders: readonly FinderPlan[],
  onFound: OnFound = async () => {},
): Promise<RealLinks> {
  const wanted = new Set(missing);
  const useful = finders.filter((finder) => finder.musicApps.some((musicApp) => wanted.has(musicApp)));
  const answers = new Map<FinderPlan, LinksFound>();
  const started = new Set<FinderPlan>();
  const handed = new Set<MusicAppId>();
  const inOrder = () => useful.flatMap((finder) => answers.get(finder) ?? []);
  const found = () => inOrder().reduce<FoundDetails>((merged, answer) => fillGaps(merged, answer.details), {});

  async function handOn(): Promise<void> {
    const settled = bestLinks(inOrder(), wanted).filter(
      ({ musicApp }) => !handed.has(musicApp) && allAnswered(musicApp, useful, answers),
    );
    if (settled.length === 0) return;
    for (const link of settled) handed.add(link.musicApp);
    try {
      await onFound(settled);
    } catch {
      // The result still carries every link.
    }
  }

  async function startReady(): Promise<void> {
    const known = fillGaps(details, found());
    const ready = useful.filter((finder) => !started.has(finder) && finder.canRun(known));
    for (const finder of ready) started.add(finder);
    await Promise.all(
      ready.map(async (finder) => {
        answers.set(finder, await findLinks(finder.name, known));
        await handOn();
        await startReady();
      }),
    );
  }

  await startReady();
  const all = inOrder();
  return {
    links: bestLinks(all, wanted),
    details: found(),
    failed: all.some((answer) => answer.failed),
  };
}

/** Whether every finder covering `musicApp` has answered, so that its link is final. */
function allAnswered(
  musicApp: MusicAppId,
  finders: readonly FinderPlan[],
  answers: ReadonlyMap<FinderPlan, LinksFound>,
): boolean {
  return finders.every((finder) => !finder.musicApps.includes(musicApp) || answers.has(finder));
}

/** `answers` in list order, so a tie goes to the earlier finder. */
function bestLinks(answers: readonly LinksFound[], wanted: ReadonlySet<MusicAppId>): MusicAppLink[] {
  const best = new Map<MusicAppId, MusicAppLink>();
  for (const link of answers.flatMap((answer) => answer.links)) {
    if (!wanted.has(link.musicApp) || !onMusicAppHost(link) || strength(link) === 0) continue;
    const held = best.get(link.musicApp);
    if (held === undefined || strength(link) > strength(held)) best.set(link.musicApp, link);
  }
  return [...best.values()];
}

export function fillGaps<T extends FoundDetails>(details: T, more: FoundDetails): T {
  const fills: FoundDetails = {};
  for (const key of DETAIL_KEYS) {
    if (isGap(key, details[key]) && !isGap(key, more[key])) Object.assign(fills, { [key]: more[key] });
  }
  return { ...details, ...fills };
}

const DETAIL_KEYS = ["isrc", "title", "artist", "album", "durationMs", "artworkUrl"] as const;

const isGap = (key: (typeof DETAIL_KEYS)[number], value: string | number | null | undefined): boolean =>
  value === null || value === undefined || ((key === "artist" || key === "title") && value === "");

/** Any other match kind is not a finder's link. */
const STRENGTH: Partial<Record<MatchKind, number>> = { isrc: 2, fuzzy: 1 };
const strength = (link: MusicAppLink): number => STRENGTH[link.match] ?? 0;
