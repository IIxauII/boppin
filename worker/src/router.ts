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
import { readSmall } from "./http/http";
import type { BopStore } from "./bops/bop-store";
import { describe, logError } from "./lib/log";
import type { Looks } from "./looks/looks";
import { pasteAndOpen, type PastedBop } from "./looks/paste-and-open";
import type { SongSuggest } from "./suggestions/song-search";
import { robotsTxt, sitemapXml } from "./robots-and-sitemap";
import { linksRoute, liveRoute, bopPageRoute } from "./bop-page-route";
import type { SourceMusicApp } from "./music-apps/source-music-apps";
import { refusalAnswer } from "./app-answers";
import { appEndpoint, ENDED_VERSIONS } from "./app-endpoints";
import { refusalText } from "./refusal-text";

export interface RouterOptions {
  readonly looksFor: (env: Env) => {
    readonly looks: Looks;
    readonly store: Pick<BopStore, "find" | "open" | "connect">;
    readonly sourceMusicApps: readonly SourceMusicApp[];
  };
  readonly suggestFor: (env: Env, request: Request) => SongSuggest;
  readonly pasteAllowed: (env: Env, request: Request) => Promise<boolean>;
  readonly endedVersions?: ReadonlySet<string> | undefined;
}

type RequestParts = ReturnType<RouterOptions["looksFor"]>;

// A form writes each UTF-16 code unit as at most three bytes of UTF-8, and each byte as %XX.
const FORM_BYTES_PER_CODE_UNIT = 3 * 3;
const TOO_LONG = Symbol("a body longer than the longest paste fills");

// A page loaded before a deploy still calls the unversioned addresses.
const PASTE_ADDRESSES: ReadonlySet<string> = new Set([PASTE_ENDPOINT, "/api/paste"]);
const SUGGESTION_ROWS_ADDRESSES: ReadonlySet<string> = new Set([SUGGESTION_ROWS_ENDPOINT, "/api/suggest"]);
const ENDPOINT_NAMES = BOP_PAGE_ENDPOINT_NAMES.join("|");
const BOP_PAGE_ENDPOINTS = new RegExp(`^/api/v1/bop-pages/([^/]+)/(${ENDPOINT_NAMES})$`, "u");
const BOP_PAGE_ROUTE = new RegExp(`^/${BOP_PAGE_FOLDER}/([^/]+)(?:/(${ENDPOINT_NAMES}))?/?$`, "u");

const PAGE_MISSING: Message = (language) => ({
  title: TEXTS[language].pageMissingTitle,
  text: TEXTS[language].pageMissingText,
});
const FAILED: Message = (language) => ({ title: TEXTS[language].failedTitle, text: TEXTS[language].failedText });

function pasteAnswer(answer: PasteAnswer, status: number, headers: Readonly<Record<string, string>> = {}): Response {
  return Response.json(answer, { status, headers: { ...headers, "Cache-Control": "private, no-store" } });
}

function songSearchNeedsScript(): Refusal {
  return refused("songSearchNeedsScript");
}

function plain(text: string, status: number, headers: Readonly<Record<string, string>> = {}): Response {
  const all = new Headers(headers);
  all.set("Content-Type", "text/plain; charset=utf-8");
  all.set("Cache-Control", "no-store");
  return new Response(text, { status, headers: all });
}

async function readField(request: Request, name: string): Promise<string | typeof TOO_LONG | null> {
  const type = (request.headers.get("Content-Type") ?? "").toLowerCase();
  if (!type.includes("application/x-www-form-urlencoded")) return null;
  const text = await readSmall(request.body, `${name}=`.length + LONGEST_PASTE * FORM_BYTES_PER_CODE_UNIT);
  return text === null ? TOO_LONG : (new URLSearchParams(text).get(name) ?? "");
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
    if (PASTE_ADDRESSES.has(pathname)) {
      if (request.method !== "POST") return plain("Method not allowed", 405, { Allow: "POST" });
      return await handlePaste(call);
    }
    if (SUGGESTION_ROWS_ADDRESSES.has(pathname)) {
      if (request.method !== "POST") return plain("Method not allowed", 405, { Allow: "POST" });
      return await handleSuggest(call);
    }
    if (forBoppinApp(pathname)) return await handleBoppinApp(call);
    if (request.method !== "GET" && request.method !== "HEAD")
      return plain("Method not allowed", 405, { Allow: "GET, HEAD" });
    return await readPage(call);
  } catch (error) {
    logError({ event: "unhandled", path: pathname, error: describe(error) });
    if (forBoppinApp(pathname)) return refusalAnswer(refused("lookFailed"), []);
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

function forBoppinApp(pathname: string): boolean {
  return (
    pathname.startsWith("/api/") &&
    !PASTE_ADDRESSES.has(pathname) &&
    !SUGGESTION_ROWS_ADDRESSES.has(pathname) &&
    !BOP_PAGE_ENDPOINTS.test(pathname)
  );
}

function languageOf(request: Request): Language {
  return readerLanguage(request.headers.get("Accept-Language"));
}

async function handlePaste(call: Call): Promise<Response> {
  const { request, env, url, options } = call;
  const field = await readField(request, "url");
  if (field === null) return plain('Post the paste box\'s form: a field named "url".', 400);
  // The box takes no more than the longest paste, so only a post made by hand loses its text here.
  const pasted = field === TOO_LONG ? "" : field;

  const parts = options.looksFor(env);
  const { sourceMusicApps } = parts;
  // The page's script asks for JSON, as its fetch would follow the 303 and load the bop page a second time.
  const json = asksForJson(request.headers.get("Accept"));
  const result = await bopFromField(call, parts, field);
  if (result instanceof Refusal) {
    const message = (language: Language) => refusalText(result, language, sourceMusicApps);
    if (json) return pasteAnswer({ error: message(languageOf(request)), canRetry: result.tryAgain }, result.status);
    return pasteFailedPage(request, url, { pasted, message, status: result.status, sourceMusicApps });
  }

  const to = arrivalUrl(result.bop.recording.id);
  if (json) return pasteAnswer({ to }, 200, result.headers);
  return redirect(to, 303, result.headers);
}

async function bopFromField(
  { request, env, ctx, url, options }: Call,
  parts: RequestParts,
  field: string | typeof TOO_LONG,
): Promise<PastedBop | Refusal> {
  if (!(await options.pasteAllowed(env, request))) return refused("pasteLimit");
  if (field === TOO_LONG) return refused("pasteTooLong");
  return pasteAndOpen(parts, ctx).paste(field, url.hostname, songSearchNeedsScript());
}

// A GET would put the typed words in the address, which goes into the Worker's logs.
async function handleSuggest({ request, env, url, options }: Call): Promise<Response> {
  const typed = await readField(request, "q");
  if (typed === null || typed === TOO_LONG) return plain('Post a field named "q".', 400);
  const words = songSearchWords(typed, url.hostname);
  return suggestAnswer(words === null ? "paste" : await options.suggestFor(env, request)(words));
}

function handleBoppinApp({ request, env, ctx, url, options }: Call): Promise<Response> {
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
  if (pathname === "/robots.txt") return robotsTxt(url.origin);
  if (pathname === "/sitemap.xml") return sitemapXml(url.origin);
  const [, id, endpoint] = BOP_PAGE_ROUTE.exec(pathname) ?? BOP_PAGE_ENDPOINTS.exec(pathname) ?? [];
  if (id !== undefined) return readBopPage(call, parts, id, endpoint);
  return messagePage(languageOf(request), PAGE_MISSING, 404);
}

async function readBopPage(
  { request, ctx, url }: Call,
  parts: RequestParts,
  id: string,
  endpoint: string | undefined,
): Promise<Response> {
  const { store } = parts;
  if (endpoint === "live") return liveRoute(request, id, (bopId, upgrade) => store.connect(bopId, upgrade, "website"));
  if (endpoint === "links") return linksRoute(id, (bopId) => store.find({ id: bopId }));
  const opened = await pasteAndOpen(parts, ctx).open(request, id);
  return bopPageRoute(request, url, opened instanceof Refusal ? null : opened);
}
