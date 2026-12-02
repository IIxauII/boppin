// The order a bop page lists the Catalog's music apps in for one reader, and which of them show before
// "More apps". Everything here is a static table: nothing is looked up while a page is built.
// The rows come from the per-country research for #85 (branch research/apps-by-country).

import { CATALOG, type MusicAppId } from "./catalog";

/** ISO 3166-1 alpha-2, upper case. */
export type Country = string;

/** Whose bop page it is: where they are, and their Saved music app. */
export interface Reader {
  country: Country | null;
  savedMusicApp: MusicAppId | null;
}

const MUSIC_APPS_SHOWN = 5;

const countries = (list: string): ReadonlySet<Country> => new Set(list.split(" "));

/** The other music apps follow in the Catalog's order. */
const DEFAULT_HEAD: readonly MusicAppId[] = ["spotify", "youtube", "apple", "amazon"];

/** Where a country's listeners differ from the default. The music apps a row doesn't name follow in default order. */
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

const HEAD_BY_COUNTRY = new Map<Country, readonly MusicAppId[]>(COUNTRY_HEADS.flatMap(([countries, head]) => countries.split(" ").map((country) => [country, head])));

/**
 * Where each music app says it is offered, in whichever form is shorter; a music app without a rule plays
 * everywhere (SoundCloud, Audiomack and Bandcamp publish no list). Read in November 2026 from each music app's own page, except
 * Amazon Music's: its page refuses automated readers and wasn't found by hand, so its list is the
 * one Wikipedia takes from that page. A "not" list leaves out dependent
 * territories: a music app's list rarely names them though the music app reaches them from the parent country,
 * and hiding the music app a reader uses costs more than showing one that doesn't play.
 */
const PLAYS: Partial<Record<MusicAppId, { only: ReadonlySet<Country> } | { not: ReadonlySet<Country> }>> = {
  spotify: { not: countries("AF CF CN CU EH ER IR KP MM RU SD SO SS SY TM VA YE") },
  apple: { not: countries("AD AF BD BI CF CU DJ EH ER ET GN GQ HT IR KI KM KP LI LS MC MH NR PS PW SD SM SO SS SY TG TL TV VA WS") },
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
    only: countries("AR AT AU BE BG BO BR CA CL CO CR CY CZ DE DO EC EE ES FI FR GB GR GT HN HU IE IN IS IT JP LI LT LU LV MT MX NI NL NZ PA PE PL PT PY SE SK SV US UY"),
  },
  qobuz: { only: countries("AR AT AU BE BR CA CH CL CO DE DK ES FI FR GB IE IT JP LU MX NL NO NZ PL PT SE US") },
  // Its pages open abroad, but it blocks playback outside mainland China by IP (#85's research, from its music app ranking research).
  qqmusic: { only: countries("CN") },
};

function plays(musicApp: MusicAppId, country: Country | null): boolean {
  const rule = PLAYS[musicApp];
  if (rule === undefined) return true;
  if ("not" in rule) return country === null || !rule.not.has(country);
  // With no country, a music app that plays in one country alone is taken not to play.
  return country === null ? rule.only.size > 1 : rule.only.has(country);
}

function ranked({ country, savedMusicApp }: Reader): MusicAppId[] {
  const head = (country === null ? undefined : HEAD_BY_COUNTRY.get(country)) ?? DEFAULT_HEAD;
  const byListeners = [...new Set([...head, ...DEFAULT_HEAD, ...CATALOG.map((musicApp) => musicApp.id)])];
  const byCountry = [...byListeners.filter((musicApp) => plays(musicApp, country)), ...byListeners.filter((musicApp) => !plays(musicApp, country))];
  return savedMusicApp === null ? byCountry : [savedMusicApp, ...byCountry.filter((musicApp) => musicApp !== savedMusicApp)];
}

/**
 * Cut where "More apps" starts. A link's match doesn't count, so a search link keeps its place when
 * its real link is found.
 */
export function inReaderOrder<T extends { musicApp: MusicAppId }>(links: readonly T[], reader: Reader): { shown: T[]; more: T[] } {
  const order = ranked(reader);
  const ordered = [...links].sort((a, b) => order.indexOf(a.musicApp) - order.indexOf(b.musicApp));
  return { shown: ordered.slice(0, MUSIC_APPS_SHOWN), more: ordered.slice(MUSIC_APPS_SHOWN) };
}

