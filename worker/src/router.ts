import { arrivalUrl, asksForJson, changeDecision, inAskedFormat, landingRoute, messagePage, PASTE_ENDPOINT, pasteFailedPage, privacyPage, readerLanguage, redirect, SUGGESTION_ROWS_ENDPOINT, suggestAnswer, type Message, type PasteAnswer } from "@boppin/website";
import { Refusal, parseLink, refused, songSearchWords } from "@boppin/paste";
import { TEXTS, type Language } from "@boppin/texts/worker";
import { readSmall } from "./lib/http";
import type { BopStore } from "./bop-store";
import { describe, logError } from "./lib/log";
import type { Pasted, Looks } from "./looks";
import type { SongSuggest } from "./song-search";
import { robotsTxt, sitemapXml } from "./robots-and-sitemap";
import { linksRoute, liveRoute, bopPageRoute } from "./bop-page-route";
import type { SourceMusicApp } from "./source-music-apps";
import { appEndpoint, ENDED_VERSIONS } from "./app-endpoints";
import { refusalText } from "./refusal-text";

export interface RouterOptions {
  /**
   * Production runs the steps of `Looks` through the STEPS binding; tests run them in-process.
   * `sourceMusicApps` are the switched-on ones `Looks` takes pastes from: the pages name them.
   */
  looksFor(env: Env): { looks: Looks; store: Pick<BopStore, "find" | "connect">; sourceMusicApps: readonly SourceMusicApp[] };
  /** Per request: the visitor's limit is counted from the request. */
  suggestFor(env: Env, request: Request): SongSuggest;
  /** `ENDED_VERSIONS` unless a test ends one for itself. */
  endedVersions?: ReadonlySet<string>;
}

const MAX_BODY_BYTES = 8 * 1024;

// The browser's endpoints answer at the versioned addresses the pages call, and at the unversioned
// ones a page loaded before a deploy still calls (../docs/adr/0003-each-endpoint-is-versioned-on-its-own.md).
const PASTE_ADDRESSES: ReadonlySet<string> = new Set([PASTE_ENDPOINT, "/api/paste"]);
const SUGGESTION_ROWS_ADDRESSES: ReadonlySet<string> = new Set([SUGGESTION_ROWS_ENDPOINT, "/api/suggest"]);
/** Both of the bop page's endpoints, `liveEndpoint` and `linksEndpoint` in `@boppin/website`. */
const BOP_PAGE_ENDPOINTS = /^\/api\/v1\/bop-pages\/([^/]+)\/(live|links)$/;

const PAGE_MISSING: Message = (language) => ({ title: TEXTS[language].pageMissingTitle, text: TEXTS[language].pageMissingText });
const FAILED: Message = (language) => ({ title: TEXTS[language].failedTitle, text: TEXTS[language].failedText });

/** Kept by no shared cache, as the 303 it stands in for. */
function pasteAnswer(answer: PasteAnswer, status: number, headers: Record<string, string> = {}): Response {
  return Response.json(answer, { status, headers: { ...headers, "Cache-Control": "private, no-store" } });
}

/**
 * Words reach the paste endpoint only from a browser without the page's script: with it, the
 * Suggestions are the song search and only a picked row's link is posted.
 */
function songSearchNeedsScript(): Refusal {
  return refused("songSearchNeedsScript");
}

function plain(text: string, status: number, headers: HeadersInit = {}): Response {
  const all = new Headers(headers);
  all.set("Content-Type", "text/plain; charset=utf-8");
  all.set("Cache-Control", "no-store");
  return new Response(text, { status, headers: all });
}

/** Only the paste box's posts: the body is one field, so reading stops as soon as it is clearly something else. */
async function readField(request: Request, name: string): Promise<string | null> {
  const type = (request.headers.get("Content-Type") ?? "").toLowerCase();
  if (!type.includes("application/x-www-form-urlencoded")) return null;
  const text = await readSmall(request.body, MAX_BODY_BYTES);
  return text === null ? null : (new URLSearchParams(text).get(name) ?? "");
}


/** One instance lives for the life of the isolate, so it keeps no request state. */
export function createRouter(options: RouterOptions): { fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> } {
  async function handlePaste(request: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
    const pasted = await readField(request, "url");
    if (pasted === null) return plain('Post the paste box\'s form: a field named "url".', 400);

    const { looks, sourceMusicApps } = options.looksFor(env);
    // The page's script asks for JSON, so that it opens the bop page once, by a plain navigation.
    const json = asksForJson(request.headers.get("Accept"));
    let result: Pasted;
    try {
      if (parseLink(pasted, url.hostname).kind === "words") throw songSearchNeedsScript();
      result = await looks.paste(pasted, url.hostname);
    } catch (error) {
      if (!(error instanceof Refusal)) logError({ event: "paste_failed", error: describe(error) });
      const refusal = error instanceof Refusal ? error : refused("lookFailed");
      const message = (language: Language) => refusalText(refusal, language, sourceMusicApps);
      if (json) return pasteAnswer({ error: message(readerLanguage(request.headers.get("Accept-Language"))) }, refusal.status);
      return pasteFailedPage(request, url, { pasted, message, status: refusal.status, sourceMusicApps });
    }
    if (result.look !== null) ctx.waitUntil(result.look);

    // The number of requests made to music apps before the answer, so a cache hit can be shown to have made none.
    const headers = { "X-Boppin-Cache": result.cached ? "HIT" : "MISS", "X-Boppin-Upstream-Calls": String(result.upstreamCalls) };
    const to = arrivalUrl(result.bop.recording.id);
    if (json) return pasteAnswer({ to }, 200, headers);
    return redirect(to, 303, headers);
  }

  // A post, not a GET with the words in its address, as the address goes into the Worker's logs.
  async function handleSuggest(request: Request, env: Env, url: URL): Promise<Response> {
    const typed = await readField(request, "q");
    if (typed === null) return plain('Post a field named "q".', 400);
    const words = songSearchWords(typed, url.hostname);
    return suggestAnswer(words === null ? "paste" : await options.suggestFor(env, request)(words));
  }

  const routes: { fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> } = {
    async fetch(request, env, ctx): Promise<Response> {
      const url = new URL(request.url);
      // One address for everything: www.boppin.de/… goes to boppin.de/… (308 keeps the method).
      if (url.hostname.startsWith("www.")) {
        url.hostname = url.hostname.slice(4);
        return new Response(null, { status: 308, headers: { Location: url.toString(), "Cache-Control": "public, max-age=86400" } });
      }
      const { pathname } = url;
      const read = request.method === "GET" || request.method === "HEAD";
      try {
        if (PASTE_ADDRESSES.has(pathname)) {
          if (request.method !== "POST") return plain("Method not allowed", 405, { Allow: "POST" });
          return await handlePaste(request, env, ctx, url);
        }
        if (SUGGESTION_ROWS_ADDRESSES.has(pathname)) {
          if (request.method !== "POST") return plain("Method not allowed", 405, { Allow: "POST" });
          return await handleSuggest(request, env, url);
        }
        if (pathname.startsWith("/api/") && !BOP_PAGE_ENDPOINTS.test(pathname)) {
          return appEndpoint(request, pathname, { sourceMusicApps: options.looksFor(env).sourceMusicApps, endedVersions: options.endedVersions ?? ENDED_VERSIONS });
        }
        if (!read) return plain("Method not allowed", 405, { Allow: "GET, HEAD" });
        const { looks, store, sourceMusicApps } = options.looksFor(env);
        const find = (id: string) => store.find({ id });
        if (pathname === "/") return landingRoute(request, url, sourceMusicApps);
        if (pathname === "/change") return changeDecision(request, url);
        if (pathname === "/privacy") return privacyPage(readerLanguage(request.headers.get("Accept-Language")));
        if (pathname === "/robots.txt") return robotsTxt(url.origin);
        if (pathname === "/sitemap.xml") return sitemapXml(url.origin);
        const bopRoute = /^\/s\/([^/]+)(?:\/(live|links))?\/?$/.exec(pathname) ?? BOP_PAGE_ENDPOINTS.exec(pathname);
        if (bopRoute !== null) {
          const id = bopRoute[1] as string;
          if (bopRoute[2] === "live") return await liveRoute(request, id, (bopId, upgrade) => store.connect(bopId, upgrade));
          if (bopRoute[2] === "links") return await linksRoute(id, find);
          return await bopPageRoute(request, url, id, async (bopId, byPerson) => {
            const opened = await looks.open(bopId, byPerson);
            if (opened?.look) ctx.waitUntil(opened.look);
            return opened;
          });
        }

        return messagePage(readerLanguage(request.headers.get("Accept-Language")), PAGE_MISSING, 404);
      } catch (error) {
        logError({ event: "unhandled", path: pathname, error: describe(error) });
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
