import { CATALOG, type MusicAppId } from "./catalog";

/** ISO 3166-1 alpha-2, upper case. */
export type Country = string;

export const MUSIC_APPS_SHOWN = 5;

const countries = (list: string): ReadonlySet<Country> => new Set(list.split(" "));

const DEFAULT_HEAD: readonly MusicAppId[] = ["spotify", "youtube", "apple", "amazon"];

/** From research into which music apps each country's listeners use. */
const COUNTRY_HEADS: ReadonlyArray<readonly [countries: string, head: readonly MusicAppId[]]> = [
  ["US DE AT GB", ["spotify", "youtube", "amazon", "apple"]],
  ["FR", ["spotify", "deezer", "youtube", "apple", "amazon", "qobuz"]],
  ["BR", ["spotify", "youtube", "deezer", "amazon", "apple"]],
  ["IN", ["youtube", "spotify", "amazon", "apple"]],
  ["PK BD LK NP KR ID", ["youtube", "spotify", "apple"]],
  ["NG GH", ["audiomack", "spotify", "apple", "youtube"]],
  ["KE TZ", ["spotify", "audiomack", "apple", "youtube"]],
  ["EG SA AE DZ BH JO KW LB MA OM PS QA TN", ["spotify", "youtube", "soundcloud", "apple", "deezer"]],
  ["CN", ["qqmusic", "apple"]],
];

const HEAD_BY_COUNTRY = new Map<Country, readonly MusicAppId[]>(
  COUNTRY_HEADS.flatMap(([codes, head]) => codes.split(" ").map((country) => [country, head])),
);

/**
 * Read in November 2026 from each music app's own page, but Amazon Music's from Wikipedia, as its page refuses
 * automated readers; SoundCloud, Audiomack and Bandcamp publish no list.
 */
const PLAYS: Partial<Record<MusicAppId, { only: ReadonlySet<Country> } | { not: ReadonlySet<Country> }>> = {
  // A `not` list has no dependent territories: a music app's own list rarely names them though it plays there, and
  // hiding the music app a reader uses costs more than showing one that doesn't play.
  spotify: { not: countries("AF CF CN CU EH ER IR KP MM RU SD SO SS SY TM VA YE") },
  apple: {
    not: countries(
      "AD AF BD BI CF CU DJ EH ER ET GN GQ HT IR KI KM KP LI LS MC MH NR PS PW SD SM SO SS SY TG TL TV VA WS",
    ),
  },
  deezer: { not: countries("AD BS BY BZ CN CU EH GY HK HT IN IR KP KR LI MC MM MO PS RU SD SM SR SS SY TT TW VA") },
  // South Korea is "paid memberships only"; Russia, "temporarily unavailable", is left out.
  youtube: {
    only: countries(
      "AE AR AS AT AU AW AZ BA BD BE BG BH BM BO BR BY CA CH CL CO CR CY CZ DE DK DO DZ EC EE EG ES FI FR GB GE GF GH GP GR GT GU HK HN HR HU " +
        "ID IE IL IN IQ IS IT JM JO JP KE KH KR KW KY KZ LA LB LI LK LT LU LV LY MA MK MP MT MX MY NG NI NL NO NP NZ OM PA PE PF PG PH PK PL PR " +
        "PT PY QA RE RO RS SA SE SG SI SK SN SV TC TH TN TR TW TZ UA UG US UY VE VI VN YE ZA ZW",
    ),
  },
  tidal: {
    only: countries(
      "AD AE AL AR AT AU BA BE BG BR CA CH CL CO CY CZ DE DK DO EE ES FI FR GB GR HK HR HU IE IL IS IT JM LI LT LU LV MC ME MK MT MX MY NG NL " +
        "NO NZ PE PL PR PT RO RS SE SG SI SK TH UG US ZA",
    ),
  },
  // Switzerland has the download store only.
  amazon: {
    only: countries(
      "AR AT AU BE BG BO BR CA CL CO CR CY CZ DE DO EC EE ES FI FR GB GR GT HN HU IE IN IS IT JP LI LT LU LV MT MX NI NL NZ PA PE PL PT PY SE SK SV US UY",
    ),
  },
  qobuz: { only: countries("AR AT AU BE BR CA CH CL CO DE DK ES FI FR GB IE IT JP LU MX NL NO NZ PL PT SE US") },
  // Its pages open abroad, but it blocks playback outside mainland China by IP.
  qqmusic: { only: countries("CN") },
};

function plays(musicApp: MusicAppId, country: Country | null): boolean {
  const rule = PLAYS[musicApp];
  if (rule === undefined) return true;
  if ("not" in rule) return country === null || !rule.not.has(country);
  // With no country, a music app that plays in one country alone is taken not to play.
  return country === null ? rule.only.size > 1 : rule.only.has(country);
}

export function countryOrder(country: Country | null): MusicAppId[] {
  const trimmed = country?.trim() ?? "";
  const code = trimmed === "" ? null : trimmed.toUpperCase();
  const head = (code === null ? undefined : HEAD_BY_COUNTRY.get(code)) ?? DEFAULT_HEAD;
  const byListeners = [...new Set([...head, ...DEFAULT_HEAD, ...CATALOG.map((musicApp) => musicApp.id)])];
  return [
    ...byListeners.filter((musicApp) => plays(musicApp, code)),
    ...byListeners.filter((musicApp) => !plays(musicApp, code)),
  ];
}

export function musicAppsToShow<Id extends string>(
  workerOrder: readonly Id[],
  savedMusicApp: string | null,
  shown: number,
): { shows: Id[]; moreApps: Id[] } {
  const saved = workerOrder.filter((musicApp) => musicApp === savedMusicApp);
  const order = [...saved, ...workerOrder.filter((musicApp) => musicApp !== savedMusicApp)];
  return { shows: order.slice(0, shown), moreApps: order.slice(shown) };
}

interface Reader {
  readonly country: Country | null;
  readonly savedMusicApp: MusicAppId | null;
}

/** Whether a link is real doesn't count, so a search link keeps its place when its real link is found. */
export function inReaderOrder<T extends { musicApp: MusicAppId }>(
  links: readonly T[],
  { country, savedMusicApp }: Reader,
): { shown: T[]; more: T[] } {
  const known = countryOrder(country);
  const linked = links.map((link) => link.musicApp);
  const workerOrder = [
    ...new Set([
      // A stored link can be for a music app the Catalog no longer holds.
      ...linked.filter((musicApp) => !known.includes(musicApp)),
      ...known.filter((musicApp) => linked.includes(musicApp)),
    ]),
  ];
  const { shows, moreApps } = musicAppsToShow(workerOrder, savedMusicApp, MUSIC_APPS_SHOWN);
  const linksOf = (ids: readonly MusicAppId[]): T[] =>
    ids.flatMap((musicApp) => links.filter((link) => link.musicApp === musicApp));
  return { shown: linksOf(shows), more: linksOf(moreApps) };
}
