import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eachSays, readPage, says } from "@boppin/website/test/page";
import { recordedFetcher, testRouter, type Routes } from "../helpers";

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

export function rows(fragment: string): Row[] {
  return readPage(fragment)
    .querySelectorAll('li.song[id^="suggest-"][role="option"][aria-selected="false"]')
    .map((row) => ({
      link: row.attributes["data-link"] ?? "",
      title: says(row, ".song-title"),
      artist: says(row, ".song-artist"),
      album: eachSays(row, ".song-album")[0] ?? null,
      cover: row.querySelector("img")?.getAttribute("src") ?? null,
    }));
}
