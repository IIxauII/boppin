import {
  arrivalUrl,
  asksForJson,
  changeDecision,
  inAskedFormat,
  landingRoute,
  messagePage,
  PASTE_ENDPOINT,
  pasteFailedPage,
  privacyPage,
  readerLanguage,
  redirect,
  settingsPage,
  SUGGESTION_ROWS_ENDPOINT,
  suggestAnswer,
  supportPage,
  type Message,
  type PasteAnswer,
} from "@boppin/website";
import { LONGEST_PASTE, Refusal, refused, songSearchWords } from "@boppin/paste";
import { BOP_PAGE_ENDPOINT_NAMES, BOP_PAGE_FOLDER } from "@boppin/bop";
import { TEXTS, type Language } from "@boppin/texts/worker";
import { readSmall } from "./lib/http";
import type { BopStore } from "./bop-store";
import { describe, logError } from "./lib/log";
import type { Looks } from "./looks";
import { pasteAndOpen } from "./paste-and-open";
import type { SongSuggest } from "./song-search";
import { robotsTxt, sitemapXml } from "./robots-and-sitemap";
import { linksRoute, liveRoute, bopPageRoute } from "./bop-page-route";
import type { SourceMusicApp } from "./source-music-apps";
import { appEndpoint, ENDED_VERSIONS, refusalAnswer } from "./app-endpoints";
import { refusalText } from "./refusal-text";

export interface RouterOptions {
  /**
   * Production runs the steps of `Looks` through the STEPS binding; tests run them in-process.
   * `sourceMusicApps` are the switched-on ones `Looks` takes pastes from: the pages name them.
   */
  readonly looksFor: (env: Env) => {
    readonly looks: Looks;
    readonly store: Pick<BopStore, "find" | "open" | "connect">;
    readonly sourceMusicApps: readonly SourceMusicApp[];
  };
  /** Per request: the visitor's limit is counted from the request. */
  readonly suggestFor: (env: Env, request: Request) => SongSuggest;
  /** `ENDED_VERSIONS` unless a test ends one for itself. */
  readonly endedVersions?: ReadonlySet<string> | undefined;
}

// A form writes each UTF-16 code unit as at most three bytes of UTF-8, and each byte as %XX.
const FORM_BYTES_PER_CODE_UNIT = 3 * 3;
const TOO_LONG = Symbol("a body longer than the longest paste fills");

// The browser's endpoints answer at the versioned addresses the pages call, and at the unversioned
// ones a page loaded before a deploy still calls (../docs/adr/0003-each-endpoint-is-versioned-on-its-own.md).
const PASTE_ADDRESSES: ReadonlySet<string> = new Set([PASTE_ENDPOINT, "/api/paste"]);
const SUGGESTION_ROWS_ADDRESSES: ReadonlySet<string> = new Set([SUGGESTION_ROWS_ENDPOINT, "/api/suggest"]);
/** Both of the bop page's endpoints, `liveEndpoint` and `linksEndpoint` in `@boppin/website`. */
const ENDPOINT_NAMES = BOP_PAGE_ENDPOINT_NAMES.join("|");
const BOP_PAGE_ENDPOINTS = new RegExp(`^/api/v1/bop-pages/([^/]+)/(${ENDPOINT_NAMES})$`, "u");
// A trailing slash is served too, though no claim takes it: the browser shows that bop page.
const BOP_PAGE_ROUTE = new RegExp(`^/${BOP_PAGE_FOLDER}/([^/]+)(?:/(${ENDPOINT_NAMES}))?/?$`, "u");

const PAGE_MISSING: Message = (language) => ({
  title: TEXTS[language].pageMissingTitle,
  text: TEXTS[language].pageMissingText,
});
const FAILED: Message = (language) => ({ title: TEXTS[language].failedTitle, text: TEXTS[language].failedText });

/** Kept by no shared cache, as the 303 it stands in for. */
function pasteAnswer(answer: PasteAnswer, status: number, headers: Readonly<Record<string, string>> = {}): Response {
  return Response.json(answer, { status, headers: { ...headers, "Cache-Control": "private, no-store" } });
}

/**
 * Words reach the paste endpoint only from a browser without the page's script: with it, the
 * Suggestions are the song search and only a picked row's link is posted.
 */
function songSearchNeedsScript(): Refusal {
  return refused("songSearchNeedsScript");
}

function plain(text: string, status: number, headers: Readonly<Record<string, string>> = {}): Response {
  const all = new Headers(headers);
  all.set("Content-Type", "text/plain; charset=utf-8");
  all.set("Cache-Control", "no-store");
  return new Response(text, { status, headers: all });
}

/** Only the paste box's posts: the body is one field, so reading stops as soon as it is clearly something else. */
async function readField(request: Request, name: string): Promise<string | typeof TOO_LONG | null> {
  const type = (request.headers.get("Content-Type") ?? "").toLowerCase();
  if (!type.includes("application/x-www-form-urlencoded")) return null;
  const text = await readSmall(request.body, `${name}=`.length + LONGEST_PASTE * FORM_BYTES_PER_CODE_UNIT);
  return text === null ? TOO_LONG : (new URLSearchParams(text).get(name) ?? "");
}

/** One instance lives for the life of the isolate, so it keeps no request state. */
export function createRouter(options: RouterOptions): {
  readonly fetch: (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;
} {
  async function handlePaste(request: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
    const field = await readField(request, "url");
    if (field === null) return plain('Post the paste box\'s form: a field named "url".', 400);
    // Only a post made by hand gets here too long: the box itself takes no more than the longest paste.
    const pasted = field === TOO_LONG ? "" : field;

    const parts = options.looksFor(env);
    const { sourceMusicApps } = parts;
    // The page's script asks for JSON, so that it opens the bop page once, by a plain navigation.
    const json = asksForJson(request.headers.get("Accept"));
    const result =
      field === TOO_LONG
        ? refused("pasteTooLong")
        : await pasteAndOpen(parts, ctx).paste(pasted, url.hostname, songSearchNeedsScript());
    if (result instanceof Refusal) {
      const message = (language: Language) => refusalText(result, language, sourceMusicApps);
      if (json)
        return pasteAnswer(
          { error: message(readerLanguage(request.headers.get("Accept-Language"))), canRetry: result.tryAgain },
          result.status,
        );
      return pasteFailedPage(request, url, { pasted, message, status: result.status, sourceMusicApps });
    }

    const to = arrivalUrl(result.bop.recording.id);
    if (json) return pasteAnswer({ to }, 200, result.headers);
    return redirect(to, 303, result.headers);
  }

  // A post, not a GET with the words in its address, as the address goes into the Worker's logs.
  async function handleSuggest(request: Request, env: Env, url: URL): Promise<Response> {
    const typed = await readField(request, "q");
    if (typed === null || typed === TOO_LONG) return plain('Post a field named "q".', 400);
    const words = songSearchWords(typed, url.hostname);
    return suggestAnswer(words === null ? "paste" : await options.suggestFor(env, request)(words));
  }

  const routes: { readonly fetch: (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response> } = {
    async fetch(request, env, ctx): Promise<Response> {
      const url = new URL(request.url);
      // One address for everything: www.boppin.de/… goes to boppin.de/… (308 keeps the method).
      if (url.hostname.startsWith("www.")) {
        url.hostname = url.hostname.slice(4);
        return new Response(null, {
          status: 308,
          headers: { Location: url.toString(), "Cache-Control": "public, max-age=86400" },
        });
      }
      const { pathname } = url;
      const read = request.method === "GET" || request.method === "HEAD";
      const forBoppinApp =
        pathname.startsWith("/api/") &&
        !PASTE_ADDRESSES.has(pathname) &&
        !SUGGESTION_ROWS_ADDRESSES.has(pathname) &&
        !BOP_PAGE_ENDPOINTS.test(pathname);
      try {
        if (PASTE_ADDRESSES.has(pathname)) {
          if (request.method !== "POST") return plain("Method not allowed", 405, { Allow: "POST" });
          return await handlePaste(request, env, ctx, url);
        }
        if (SUGGESTION_ROWS_ADDRESSES.has(pathname)) {
          if (request.method !== "POST") return plain("Method not allowed", 405, { Allow: "POST" });
          return await handleSuggest(request, env, url);
        }
        if (forBoppinApp) {
          return await appEndpoint(request, pathname, {
            endedVersions: options.endedVersions ?? ENDED_VERSIONS,
            ctx,
            parts: options.looksFor(env),
            suggest: options.suggestFor(env, request),
          });
        }
        if (!read) return plain("Method not allowed", 405, { Allow: "GET, HEAD" });
        const parts = options.looksFor(env);
        const { store, sourceMusicApps } = parts;
        const find = (id: string) => store.find({ id });
        if (pathname === "/") return landingRoute(request, url, sourceMusicApps);
        if (pathname === "/change") return changeDecision(request, url);
        if (pathname === "/settings") return settingsPage(request);
        if (pathname === "/privacy") return privacyPage(readerLanguage(request.headers.get("Accept-Language")));
        if (pathname === "/support") return supportPage(readerLanguage(request.headers.get("Accept-Language")));
        if (pathname === "/robots.txt") return robotsTxt(url.origin);
        if (pathname === "/sitemap.xml") return sitemapXml(url.origin);
        const [, id, endpoint] = BOP_PAGE_ROUTE.exec(pathname) ?? BOP_PAGE_ENDPOINTS.exec(pathname) ?? [];
        if (id !== undefined) {
          if (endpoint === "live")
            return await liveRoute(request, id, (bopId, upgrade) => store.connect(bopId, upgrade, "website"));
          if (endpoint === "links") return await linksRoute(id, find);
          const opened = await pasteAndOpen(parts, ctx).open(request, id);
          return bopPageRoute(request, url, opened instanceof Refusal ? null : opened);
        }

        return messagePage(readerLanguage(request.headers.get("Accept-Language")), PAGE_MISSING, 404);
      } catch (error) {
        logError({ event: "unhandled", path: pathname, error: describe(error) });
        // A boppin app reads only a refusal: no switched-on source music apps to name, as lookFailed names none.
        if (forBoppinApp) return refusalAnswer(refused("lookFailed"), []);
        return messagePage(readerLanguage(request.headers.get("Accept-Language")), FAILED, 500);
      }
    },
  };

  return {
    async fetch(request, env, ctx): Promise<Response> {
      const response = await routes.fetch(request, env, ctx);
      try {
        return inAskedFormat(request, response);
      } catch (error) {
        // The HTML page says the same: better than a 500 for a page that was found.
        logError({ event: "markdown_failed", path: new URL(request.url).pathname, error: describe(error) });
        return response;
      }
    },
  };
}
