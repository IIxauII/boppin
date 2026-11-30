// PROTOTYPE for #18 (map #2): the JSON API the apps call. Throwaway, never merged.

import { inVisitorOrder, visitorCountry } from "./apps/app-order";
import { appName, CATALOG } from "./apps/catalog";
import type { AppOptions } from "./app";
import { PasteError } from "./lib/errors";
import { readSmall } from "./lib/http";
import { SHARE_ID_PATTERN } from "./lib/ids";
import { asIsrc } from "./lib/isrc";
import { describe, logError } from "./lib/log";
import { songSearchWords } from "./lib/parse-url";
import { SUGGEST_MIN_CHARS } from "./song-search";
import { isRealMatch, type Bop } from "./types";
import { withPasteInstead } from "./ui/paste-instead";

const PREFIX = "/api/v1/";

type Body = Record<string, unknown>;

function answer(body: Body, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

/** `message` stands alone; `hint` is what to paste instead, shown only where there is a Paste box. */
function refusal(code: string, message: string, status: number, canRetry: boolean, hint: string | null = null): Response {
  return answer({ error: { code, message, hint, canRetry } }, status);
}

const RETRYABLE = new Set(["source_unavailable", "too_many"]);

function refused(error: PasteError, apps: Parameters<typeof withPasteInstead>[1]): Response {
  const whole = withPasteInstead(error, apps);
  // Some of today's messages have "Paste ..." written into them, not only `pasteInstead`.
  const split = /^(.*?\.) (Paste .*)$/s.exec(whole);
  return refusal(error.code, split?.[1] ?? whole, error.status, RETRYABLE.has(error.code), split?.[2] ?? null);
}

function bopJson(bop: Bop, request: Request) {
  const { recording } = bop;
  const { shown, more } = inVisitorOrder(bop.links, { country: visitorCountry(request), saved: null });
  return {
    id: recording.id,
    shortLink: `https://boppin.de/s/${recording.id}`,
    title: recording.title,
    artist: recording.artist,
    album: recording.album,
    cover: recording.artworkUrl,
    shown: shown.length,
    apps: [...shown, ...more].map((link) => ({ id: link.provider, name: appName(link.provider), url: link.url, real: isRealMatch(link.match) })),
  };
}

export async function appApi(request: Request, env: Env, ctx: ExecutionContext, url: URL, options: AppOptions): Promise<Response | null> {
  if (!url.pathname.startsWith(PREFIX)) return null;
  const path = url.pathname.slice(PREFIX.length);
  const { looks, store, sourceApps } = options.looksFor(env);

  async function field(name: string): Promise<string | null> {
    const text = await readSmall(request.body, 8 * 1024);
    try {
      const value = (JSON.parse(text ?? "") as Body)[name];
      return typeof value === "string" ? value : null;
    } catch {
      return null;
    }
  }

  if (path === "bops" && request.method === "POST") {
    const text = await field("text");
    if (text === null) return refusal("bad_request", "Something went wrong.", 400, false);
    const pasting = (async () => {
      const result = await looks.paste(text, url.hostname);
      if (result.look !== null) ctx.waitUntil(result.look);
      return result;
    })();
    // Keeps the paste going when the app stops waiting at 15 s, so Try again is quick.
    ctx.waitUntil(pasting.catch(() => {}));
    try {
      const { bop, look } = await pasting;
      return answer({ bop: bopJson(bop, request), looking: look !== null || (await looks.open(bop.recording.id, false))?.looking === true });
    } catch (error) {
      if (error instanceof PasteError) return refused(error, sourceApps);
      logError({ event: "resolve_failed", error: describe(error) });
      return refusal("source_unavailable", "A music service isn't answering right now. Try again in a minute.", 502, true);
    }
  }

  const bopPath = /^bops\/([^/]+)(\/live)?$/.exec(path);
  if (bopPath !== null && request.method === "GET") {
    const id = bopPath[1] as string;
    if (!SHARE_ID_PATTERN.test(id)) return refusal("not_found", "This link doesn't exist.", 404, false);
    if (bopPath[2] !== undefined) return store.connect(id, request);
    const opened = await looks.open(id, true);
    if (opened === null) return refusal("not_found", "This link doesn't exist.", 404, false);
    if (opened.look) ctx.waitUntil(opened.look);
    return answer({ bop: bopJson(opened.bop, request), looking: opened.looking });
  }

  if (path === "suggestions" && request.method === "POST") {
    const typed = await field("text");
    if (typed === null) return refusal("bad_request", "Something went wrong.", 400, false);
    const words = songSearchWords(typed, url.hostname);
    // Text that is a paste: the app shows one row, "Bop this link" or "Bop this ISRC".
    if (words === null) return answer({ kind: asIsrc(typed.trim()) === null ? "link" : "isrc", songs: [] });
    if ([...words].length < SUGGEST_MIN_CHARS) return answer({ kind: "words", songs: [] });
    const songs = await options.suggestFor(env, request)(words);
    if (songs === "limit") return refusal("too_many", "Hold your horses. Try again in a minute.", 429, true, "Or paste a link.");
    if (songs === "down") return refusal("source_unavailable", "Song search isn't working right now. Try again in a minute.", 503, true, "Or paste a link.");
    return answer({ kind: "words", songs: songs.map(({ link, ...song }) => ({ text: link, ...song })) });
  }

  if (path === "apps" && request.method === "GET") {
    const ids = CATALOG.map((app) => ({ provider: app.id }));
    const { shown, more } = inVisitorOrder(ids, { country: visitorCountry(request), saved: null });
    return answer({ shown: shown.length, apps: [...shown, ...more].map(({ provider }) => ({ id: provider, name: appName(provider) })) });
  }

  return refusal("not_found", "Something went wrong.", 404, false);
}
