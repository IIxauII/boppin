import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { recordedFetcher, testRouter, type Routes } from "./helpers";

export const ORIGIN = "https://boppin.test";

export const BLINDING_LIG = "https://api.deezer.com/search?q=blinding%20lig&limit=5";

export const BLINDING_LIGHTS = "https://api.deezer.com/search?q=blinding%20lights&limit=5";

export interface Row {
  readonly link: string;
  readonly title: string;
  readonly artist: string;
  readonly album: string | null;
  readonly cover: string | null;
}

export function setup(routes: Routes, options: { readonly now?: () => number } = {}) {
  const fake = recordedFetcher(routes);
  const logged: Array<Record<string, unknown>> = [];
  const router = testRouter(fake.fetch, { log: (entry) => void logged.push(entry), now: options.now });
  const contexts: ExecutionContext[] = [];
  const request = (path: string, init: RequestInit = {}) => {
    const ctx = createExecutionContext();
    contexts.push(ctx);
    return router.fetch(new Request(`${ORIGIN}${path}`, init), env, ctx);
  };
  const post = (path: string, body: Readonly<Record<string, string>>, init: RequestInit = {}) =>
    request(path, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(body).toString(),
      ...init,
    });
  const suggest = (words: string, init: RequestInit = {}) => post("/api/suggest", { q: words }, init);
  const settled = () => Promise.all(contexts.map((ctx) => waitOnExecutionContext(ctx)));
  return {
    suggest,
    submit: (text: string) => post("/api/paste", { url: text }),
    request,
    settled,
    calls: fake.calls,
    logged,
  };
}

/** The local limiter keeps its counts for the whole run, so each test is a visitor of its own. */
export function fromNewVisitor(): RequestInit {
  return { headers: { "Content-Type": "application/x-www-form-urlencoded", "CF-Connecting-IP": crypto.randomUUID() } };
}

/** The suggestion rows in an answer, in order: each one's link and what it shows. */
export function rows(fragment: string): Row[] {
  return [
    ...fragment.matchAll(
      /<li class="song" role="option" id="suggest-\d+" aria-selected="false" data-link="([^"]+)">([\s\S]*?)<\/li>/gu,
    ),
  ].map((match) => {
    const inner = match[2]!;
    return {
      link: match[1]!,
      title: /<span class="song-title">([^<]*)<\/span>/u.exec(inner)?.[1] ?? "",
      artist: /<span class="song-artist">([^<]*)<\/span>/u.exec(inner)?.[1] ?? "",
      album: /<span class="song-album">([^<]*)<\/span>/u.exec(inner)?.[1] ?? null,
      cover: /<img [^>]*src="([^"]+)"/u.exec(inner)?.[1] ?? null,
    };
  });
}
