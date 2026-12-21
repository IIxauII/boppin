import {
  changeDecision,
  inAskedFormat,
  landingRoute,
  messagePage,
  privacyPage,
  readerLanguage,
  settingsPage,
  supportPage,
  type Message,
} from "@boppin/website";
import { Refusal, refused } from "@boppin/paste";
import { BOP_PAGE_FOLDER } from "@boppin/bop";
import { TEXTS, type Language } from "@boppin/texts/worker";
import type { BopStore } from "./bops/bop-store";
import { describe, logError } from "./lib/log";
import type { Looks } from "./looks/looks";
import { pasteAndOpen } from "./looks/paste-and-open";
import type { SongSuggest } from "./suggestions/song-search";
import { bopPageRoute } from "./bop-page-route";
import type { SourceMusicApp } from "./music-apps/source-music-apps";
import { refusalAnswer } from "./app-answers";
import { appEndpoint, ENDED_VERSIONS, endpointName } from "./app-endpoints";

export interface RouterOptions {
  readonly looksFor: (env: Env) => {
    readonly looks: Looks;
    readonly store: Pick<BopStore, "open" | "connect">;
    readonly sourceMusicApps: readonly SourceMusicApp[];
  };
  readonly suggestFor: (env: Env, request: Request) => SongSuggest;
  readonly pasteAllowed: (env: Env, request: Request) => Promise<boolean>;
  readonly endedVersions?: ReadonlySet<string> | undefined;
}

type RequestParts = ReturnType<RouterOptions["looksFor"]>;

const ENDPOINTS_PREFIX = "/api/";
const BOP_PAGE_ROUTE = new RegExp(`^/${BOP_PAGE_FOLDER}/([^/]+)/?$`, "u");

const PAGE_MISSING: Message = (language) => ({
  title: TEXTS[language].pageMissingTitle,
  text: TEXTS[language].pageMissingText,
});
const FAILED: Message = (language) => ({ title: TEXTS[language].failedTitle, text: TEXTS[language].failedText });

function plain(text: string, status: number, headers: Readonly<Record<string, string>> = {}): Response {
  const all = new Headers(headers);
  all.set("Content-Type", "text/plain; charset=utf-8");
  all.set("Cache-Control", "no-store");
  return new Response(text, { status, headers: all });
}

interface Call {
  readonly request: Request;
  readonly env: Env;
  readonly ctx: ExecutionContext;
  readonly url: URL;
  readonly options: RouterOptions;
}

/** One instance serves every request of the isolate, so it keeps no request state. */
export function createRouter(options: RouterOptions): {
  readonly fetch: (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;
} {
  return {
    async fetch(request, env, ctx): Promise<Response> {
      const response = await route({ request, env, ctx, url: new URL(request.url), options });
      try {
        return inAskedFormat(request, response);
      } catch (error) {
        logError({ event: "markdown_failed", path: new URL(request.url).pathname, error: describe(error) });
        return response;
      }
    },
  };
}

async function route(call: Call): Promise<Response> {
  const { request, url } = call;
  if (url.hostname.startsWith("www.")) return withoutWww(url);
  const { pathname } = url;
  try {
    if (pathname.startsWith(ENDPOINTS_PREFIX)) return await handleEndpoint(call);
    if (request.method !== "GET" && request.method !== "HEAD")
      return plain("Method not allowed", 405, { Allow: "GET, HEAD" });
    return await readPage(call);
  } catch (error) {
    logError({ event: "unhandled", path: pathname, error: describe(error) });
    if (pathname.startsWith(ENDPOINTS_PREFIX)) return refusalAnswer(endpointName(pathname), refused("lookFailed"), []);
    return messagePage(languageOf(request), FAILED, 500);
  }
}

function withoutWww(url: URL): Response {
  const bare = new URL(url);
  bare.hostname = url.hostname.slice(4);
  return new Response(null, {
    status: 308,
    headers: { Location: bare.toString(), "Cache-Control": "public, max-age=86400" },
  });
}

function languageOf(request: Request): Language {
  return readerLanguage(request.headers.get("Accept-Language"));
}

function handleEndpoint({ request, env, ctx, url, options }: Call): Promise<Response> {
  return appEndpoint(request, url.pathname, {
    endedVersions: options.endedVersions ?? ENDED_VERSIONS,
    ctx,
    parts: options.looksFor(env),
    suggest: options.suggestFor(env, request),
    pasteAllowed: () => options.pasteAllowed(env, request),
  });
}

function readPage(call: Call): Response | Promise<Response> {
  const { request, env, url, options } = call;
  const { pathname } = url;
  const parts = options.looksFor(env);
  const { sourceMusicApps } = parts;
  if (pathname === "/") return landingRoute(request, url, sourceMusicApps);
  if (pathname === "/change") return changeDecision(request, url);
  if (pathname === "/settings") return settingsPage(request);
  if (pathname === "/privacy") return privacyPage(languageOf(request));
  if (pathname === "/support") return supportPage(languageOf(request));
  const id = BOP_PAGE_ROUTE.exec(pathname)?.[1];
  if (id !== undefined) return readBopPage(call, parts, id);
  return messagePage(languageOf(request), PAGE_MISSING, 404);
}

async function readBopPage({ request, ctx, url }: Call, parts: RequestParts, id: string): Promise<Response> {
  const opened = await pasteAndOpen(parts, ctx).open(request, id);
  return bopPageRoute(request, url, opened instanceof Refusal ? null : opened);
}
