// What `mise run //tools:compare-pages` asks of both versions, so it imports nothing a version could change.

export interface Ask {
  readonly name: string;
  readonly path: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly posts?: Readonly<Record<string, string>>;
  readonly bop?: StoredBop;
  readonly looking?: boolean;
  readonly storeDown?: boolean;
}

export type StoredBop = "song" | "song without a cover, album or artist" | "song with a long title";

/** In place of every share ID, as a new bop's is random. */
export const ID = "Ab3dE9xZ";
export const NO_SUCH_SONG = "https://www.deezer.com/track/999999999999";

const SONG_LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const saved = (musicApp: string) => ({ Cookie: `saved-music-app=${musicApp}` });
const browser = (userAgent: string) => ({ "User-Agent": userAgent });

function bopPage(state: string, query = "", more: Partial<Ask> = {}): Ask {
  return { name: `Bop page, ${state}`, path: `/s/${ID}${query}`, bop: "song", ...more };
}

const BOP_PAGES: readonly Ask[] = [
  ...[true, false].flatMap((looking) => {
    const look = looking ? "look running" : "look done";
    return [
      bopPage(`${look}, Receiver`, "", { looking }),
      bopPage(`${look}, Receiver with a Saved music app`, "?show=1", { looking, headers: saved("spotify") }),
      bopPage(`${look}, Maker`, "?made=1", { looking }),
      bopPage(`${look}, Maker with a Saved music app`, "?made=1", { looking, headers: saved("spotify") }),
    ];
  }),
  bopPage("Saved music app with a Search link", "", { headers: saved("qobuz") }),
  bopPage("look running, Saved music app with a Search link", "", { looking: true, headers: saved("qobuz") }),
  bopPage("just saved, with Undo", "?show=1&saved=spotify", { headers: saved("spotify") }),
  bopPage("just stopped", "?stopped=tidal"),
  bopPage("save question answered", "", { headers: saved("asked") }),
  bopPage("Preview bot", "", { headers: browser("Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)") }),
  bopPage("no cover, album or artist", "", { bop: "song without a cover, album or artist" }),
  bopPage("long title", "", { bop: "song with a long title" }),
  { ...bopPage("slash at the end"), path: `/s/${ID}/` },
];

const PAGES: readonly Ask[] = [
  { name: "landing page", path: "/" },
  ...BOP_PAGES,
  { name: "Settings", path: "/settings" },
  { name: "Settings, Saved music app", path: "/settings", headers: saved("spotify") },
  {
    name: "Settings, iPhone",
    path: "/settings",
    headers: browser("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)"),
  },
  { name: "Settings, Android", path: "/settings", headers: browser("Mozilla/5.0 (Linux; Android 16; Pixel 10)") },
  { name: "privacy page", path: "/privacy" },
  { name: "support page", path: "/support" },
  { name: "message page, no such page", path: "/nothing-here" },
  { name: "message page, no such bop", path: "/s/AAAAAAAA" },
  { name: "message page, failure", path: "/", storeDown: true },
];

const REDIRECTS: readonly Ask[] = [
  { name: "www.", path: "https://www.boppin.test/settings?from=www" },
  { name: "an old link to a bop", path: `/?r=${ID}` },
  { ...bopPage("Auto-open"), headers: saved("spotify") },
  { ...bopPage("saves a music app", "?music-app=spotify") },
  { name: "Settings saves a music app", path: "/change?music-app=spotify" },
  { name: "Settings asks each time", path: "/change", headers: saved("spotify") },
  { name: "a Bop page stops Auto-open", path: `/change?id=${ID}`, headers: saved("spotify") },
  { name: "a Bop page's save question is answered", path: "/change?asked=1" },
];

const paste = (what: string, text: string): Ask => ({
  name: `endpoint, a paste, ${what}`,
  path: "/api/v1/bops",
  posts: { text },
});

const ENDPOINTS: readonly Ask[] = [
  paste("a song link", SONG_LINK),
  paste("unknown site", "https://example.com/<b>song</b>"),
  paste("no such song", NO_SUCH_SONG),
  paste("words", "never gonna give you up"),
  paste("too long", "a".repeat(5_000)),
  { name: "endpoint, a bop", path: `/api/v1/bops/${ID}`, bop: "song" },
  { name: "endpoint, no such bop", path: "/api/v1/bops/AAAAAAAA" },
  { name: "endpoint, Suggestions for a link", path: "/api/v1/suggestions", posts: { text: SONG_LINK } },
  { name: "endpoint, no such endpoint", path: "/api/v1/nothing-here" },
];

const LANGUAGES = { English: "en", German: "de" } as const;

function inEachLanguage(asks: readonly Ask[], as: string, headers: Readonly<Record<string, string>>): Ask[] {
  return Object.entries(LANGUAGES).flatMap(([language, code]: readonly [string, string]) =>
    asks.map((ask) => ({
      ...ask,
      name: `${ask.name} (${language}${as})`,
      headers: { ...headers, "Accept-Language": code, ...ask.headers },
    })),
  );
}

export const ASKS: readonly Ask[] = [
  ...inEachLanguage(PAGES, "", { Accept: "text/html,*/*;q=0.8" }),
  ...inEachLanguage(PAGES, ", Markdown", { Accept: "text/markdown" }),
  ...REDIRECTS,
  ...ENDPOINTS,
];
