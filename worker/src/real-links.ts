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

export type FoundDetails = Partial<
  Pick<TrackMeta, "isrc" | "title" | "artist" | "album" | "durationMs" | "artworkUrl">
>;

export interface LinksFound {
  readonly links: readonly MusicAppLink[];
  readonly details: FoundDetails;
  readonly failed: boolean;
  readonly calls: number;
}

export type RealLinks = Omit<LinksFound, "calls">;

export interface FinderPlan {
  readonly name: string;
  readonly musicApps: readonly MusicAppId[];
  readonly canRun: (details: TrackMeta) => boolean;
}

export interface Finder extends FinderPlan, NeedsSecrets {
  readonly find: (details: TrackMeta, tools: FinderTools) => Promise<Pick<LinksFound, "links" | "details">>;
}

export interface QueuedFinder extends FinderPlan, NeedsSecrets {
  readonly queued: {
    readonly gapMs: number;
    readonly tries: number;
    readonly perDay?: number;
    readonly askAgainAfterMs?: number;
    readonly follows?: string;
  };
  /**
   * Throws `NotAnswered` when the music app refused for a reason that isn't the song's, and `BudgetSpent` when that
   * reason is its own count of the day.
   */
  readonly ask: (details: TrackMeta, fetcher: Fetcher, secrets: SecretValues) => Promise<readonly MusicAppLink[]>;
  readonly whenBudgetSpent?: (
    details: TrackMeta,
    fetcher: Fetcher,
    secrets: SecretValues,
  ) => Promise<readonly MusicAppLink[]>;
}

export type AnyFinder = Finder | QueuedFinder;

export interface FinderTools {
  readonly deezer: DeezerLook;
  readonly apple: AppleLook;
  readonly tidal: TidalLook;
  readonly fetcher: Fetcher;
  readonly secrets: SecretValues;
}

export function foundNothing(failed: boolean): LinksFound {
  return { links: [], details: {}, failed, calls: 0 };
}

/** Order matters among the ones asked at once: an earlier finder's details win, and its link wins a tie. */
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

export function coveredMusicApps(finders: readonly AnyFinder[]): Set<MusicAppId> {
  return new Set(finders.flatMap((finder) => finder.musicApps));
}

/** A paste waits only for Deezer's finder, which gives the details a TIDAL paste can't keep. */
export function pasteFinders(finders: readonly AnyFinder[]): Finder[] {
  return findersAtOnce(finders).filter((finder) => finder.name === "deezer");
}

export type FindLinks = (finder: string, details: TrackMeta) => Promise<LinksFound>;

export type OnFound = (links: readonly MusicAppLink[]) => Promise<void>;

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

function allAnswered(
  musicApp: MusicAppId,
  finders: readonly FinderPlan[],
  answers: ReadonlyMap<FinderPlan, LinksFound>,
): boolean {
  return finders.every((finder) => !finder.musicApps.includes(musicApp) || answers.has(finder));
}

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

const STRENGTH: Partial<Record<MatchKind, number>> = { isrc: 2, fuzzy: 1 };
const strength = (link: MusicAppLink): number => STRENGTH[link.match] ?? 0;
