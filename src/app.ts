import { appApi } from "./app-api.prototype";
import { asksForJson } from "./lib/accept";
import { PasteError } from "./lib/errors";
import { readSmall } from "./lib/http";
import type { BopStore } from "./bop-store";
import { describe, logError } from "./lib/log";
import { parseLink, songSearchWords } from "./lib/parse-url";
import { redirect } from "./lib/redirect";
import type { Pasted, Looks } from "./looks";
import { landingRoute, pasteFailedPage } from "./landing-route";
import type { SongSuggest } from "./song-search";
import { arrivalUrl, changeDecision } from "./saved-app";
import { robotsTxt, sitemapXml } from "./robots-and-sitemap";
import { linksRoute, liveRoute, shareRoute } from "./share-route";
import { suggestAnswer } from "./ui/suggestions";
import { inAskedFormat, messagePage } from "./ui/layout";
import { withPasteInstead } from "./ui/paste-instead";
import { privacyPage } from "./ui/privacy";
import type { SourceApp } from "./source-apps";

export interface AppOptions {
  /**
   * Production runs the steps of `Looks` through the STEPS binding; tests run them in-process.
   * `sourceApps` are the switched-on ones `Looks` takes pastes from: the pages name them.
   */
  looksFor(env: Env): { looks: Looks; store: Pick<BopStore, "find" | "connect">; sourceApps: readonly SourceApp[] };
  /** Per request: the visitor's limit is counted from the request. */
  suggestFor(env: Env, request: Request): SongSuggest;
}

const MAX_BODY_BYTES = 8 * 1024;

/** The paste endpoint's answer to the page's script: where to go, or the message to show under the box. */
export type PasteAnswer = { to: string } | { error: string };

/** Kept by no shared cache, as the 303 it stands in for. */
function pasteAnswer(answer: PasteAnswer, status: number, headers: Record<string, string> = {}): Response {
  return Response.json(answer, { status, headers: { ...headers, "Cache-Control": "private, no-store" } });
}

/**
 * Words reach the paste endpoint only from a browser without the page's script: with it, the
 * Suggestions are the song search and only a picked row's link is posted.
 */
function songSearchNeedsScript(): PasteError {
  return new PasteError("not_a_link", "Song search needs JavaScript. Paste a song link.");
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
export function createApp(options: AppOptions): { fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> } {
  async function handlePaste(request: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
    const pasted = await readField(request, "url");
    if (pasted === null) return plain('Post the paste box\'s form: a field named "url".', 400);

    const { looks, sourceApps } = options.looksFor(env);
    // The page's script asks for JSON, so that it opens the share page once, by a plain navigation.
    const json = asksForJson(request.headers.get("Accept"));
    let result: Pasted;
    try {
      if (parseLink(pasted, url.hostname).kind === "words") throw songSearchNeedsScript();
      result = await looks.paste(pasted, url.hostname);
    } catch (error) {
      const known = error instanceof PasteError;
      const message = known ? withPasteInstead(error, sourceApps) : "A music service didn't answer. Try again in a minute.";
      if (!known) logError({ event: "resolve_failed", error: describe(error) });
      const status = known ? error.status : 502;
      if (json) return pasteAnswer({ error: message }, status);
      return pasteFailedPage(request, url, { pasted, message, status, sourceApps });
    }
    if (result.look !== null) ctx.waitUntil(result.look);

    // The number of requests made to music services before the answer, so a cache hit can be shown to have made none.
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
        const fromApi = await appApi(request, env, ctx, url, options);
        if (fromApi !== null) return fromApi;
        if (pathname === "/api/paste") {
          if (request.method !== "POST") return plain("Method not allowed", 405, { Allow: "POST" });
          return await handlePaste(request, env, ctx, url);
        }
        if (pathname === "/api/suggest") {
          if (request.method !== "POST") return plain("Method not allowed", 405, { Allow: "POST" });
          return await handleSuggest(request, env, url);
        }
        if (!read) return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
        const { looks, store, sourceApps } = options.looksFor(env);
        const find = (id: string) => store.find({ id });
        if (pathname === "/") return landingRoute(request, url, sourceApps);
        if (pathname === "/change") return changeDecision(request, url);
        if (pathname === "/privacy") return privacyPage();
        if (pathname === "/robots.txt") return robotsTxt(url.origin);
        if (pathname === "/sitemap.xml") return sitemapXml(url.origin);
        const share = /^\/s\/([^/]+)(?:\/(live|links))?\/?$/.exec(pathname);
        if (share !== null) {
          const id = share[1] as string;
          if (share[2] === "live") return await liveRoute(request, id, (bopId, upgrade) => store.connect(bopId, upgrade));
          if (share[2] === "links") return await linksRoute(id, find);
          return await shareRoute(request, url, id, async (bopId, byPerson) => {
            const opened = await looks.open(bopId, byPerson);
            if (opened?.look) ctx.waitUntil(opened.look);
            return opened;
          });
        }

        return messagePage({ title: "Nothing here", text: "That page doesn't exist." }, 404);
      } catch (error) {
        logError({ event: "unhandled", path: pathname, error: describe(error) });
        return messagePage({ title: "Something went wrong", text: "That's on boppin, not on you. Try again in a moment." }, 500);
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
