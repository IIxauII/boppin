// The order a share page lists the Catalog's Apps in for one visitor, and which of them show before
// "More apps". Everything here is a static table: nothing is looked up while a page is built.
// The rows come from the per-country research for #85 (branch research/apps-by-country).

import type { AppId } from "../types";
import { CATALOG } from "./catalog";

/** ISO 3166-1 alpha-2, upper case. */
export type Country = string;

/** Whose share page it is: where they are, and their Saved app. */
export interface Viewer {
  country: Country | null;
  saved: AppId | null;
}

const APPS_SHOWN = 5;

const countries = (list: string): ReadonlySet<Country> => new Set(list.split(" "));

/** The other Apps follow in the Catalog's order. */
const DEFAULT_HEAD: readonly AppId[] = ["spotify", "youtube", "apple", "amazon"];

/** Where a country's listeners differ from the default. The Apps a row doesn't name follow in default order. */
const COUNTRY_HEADS: ReadonlyArray<readonly [countries: string, head: readonly AppId[]]> = [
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

const HEAD_BY_COUNTRY = new Map<Country, readonly AppId[]>(COUNTRY_HEADS.flatMap(([countries, head]) => countries.split(" ").map((country) => [country, head])));

/**
 * Where each App says it is offered, in whichever form is shorter; an App without a rule plays
 * everywhere (SoundCloud, Audiomack and Bandcamp publish no list). Read in November 2026 from each App's own page, except
 * Amazon Music's: its page refuses automated readers and wasn't found by hand, so its list is the
 * one Wikipedia takes from that page. A "not" list leaves out dependent
 * territories: an App's list rarely names them though the parent country's service reaches them,
 * and hiding the App a visitor uses costs more than showing one that doesn't play.
 */
const PLAYS: Partial<Record<AppId, { only: ReadonlySet<Country> } | { not: ReadonlySet<Country> }>> = {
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
  // Its pages open abroad, but it blocks playback outside mainland China by IP (#85's research, from its App ranking research).
  qqmusic: { only: countries("CN") },
};

function plays(app: AppId, country: Country | null): boolean {
  const rule = PLAYS[app];
  if (rule === undefined) return true;
  if ("not" in rule) return country === null || !rule.not.has(country);
  // With no country, an App that plays in one country alone is taken not to play.
  return country === null ? rule.only.size > 1 : rule.only.has(country);
}

function ranked({ country, saved }: Viewer): AppId[] {
  const head = (country === null ? undefined : HEAD_BY_COUNTRY.get(country)) ?? DEFAULT_HEAD;
  const byListeners = [...new Set([...head, ...DEFAULT_HEAD, ...CATALOG.map((app) => app.id)])];
  const byCountry = [...byListeners.filter((app) => plays(app, country)), ...byListeners.filter((app) => !plays(app, country))];
  return saved === null ? byCountry : [saved, ...byCountry.filter((app) => app !== saved)];
}

/**
 * Cut where "More apps" starts. A link's match doesn't count, so a search link keeps its place when
 * its real link is found.
 */
export function inVisitorOrder<T extends { provider: AppId }>(links: readonly T[], viewer: Viewer): { shown: T[]; more: T[] } {
  const order = ranked(viewer);
  const ordered = [...links].sort((a, b) => order.indexOf(a.provider) - order.indexOf(b.provider));
  return { shown: ordered.slice(0, APPS_SHOWN), more: ordered.slice(APPS_SHOWN) };
}

/** Cloudflare's guess from the IP address. `XX` is its "no data" and `T1` is Tor: both count as no country. */
export function visitorCountry(request: Request): Country | null {
  const country: unknown = (request.cf as { country?: unknown } | undefined)?.country;
  return typeof country === "string" && /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null;
}
