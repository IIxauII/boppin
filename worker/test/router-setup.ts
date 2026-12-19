import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterAll, expect } from "vitest";
import { SOURCE_MUSIC_APPS } from "../src/music-apps/source-music-apps";
import type { Fetcher } from "../src/lib/types";
import { listenTo, looksEnded } from "./bops";
import { HEALTHY, madeId, recordedFetcher, testRouter } from "./helpers";
import { SPOTIFY_LINK } from "./song-links";

afterAll(() => looksEnded());

export const ORIGIN = "https://boppin.test";

export const EVERY_SOURCE_MUSIC_APP_ON = {
  TIDAL_CLIENT_ID: "test-id",
  TIDAL_CLIENT_SECRET: "test-secret",
  YOUTUBE_API_KEY: "test-key",
};

export const SPOTIFY_SWITCHED_OFF = SOURCE_MUSIC_APPS.map((musicApp) =>
  musicApp.id === "spotify" ? { ...musicApp, secrets: ["TEST_SPOTIFY_KEY"] } : musicApp,
);

export type Requester = (path: string, init?: RequestInit) => Promise<Response>;

export function setup(
  fetcher: Fetcher = recordedFetcher(HEALTHY).fetch,
  options: Parameters<typeof testRouter>[1] = {},
): { request: Requester; settled: () => Promise<void> } {
  const router = testRouter(fetcher, options);
  const contexts: ExecutionContext[] = [];
  return {
    request: (path, init) => {
      const ctx = createExecutionContext();
      contexts.push(ctx);
      return router.fetch(new Request(`${ORIGIN}${path}`, init), env, ctx);
    },
    settled: async () => {
      await Promise.all(contexts.map((ctx) => waitOnExecutionContext(ctx)));
    },
  };
}

export function asking(language: string | null, headers: Readonly<Record<string, string>> = {}): RequestInit {
  return { headers: language === null ? headers : { ...headers, "Accept-Language": language } };
}

export function postForm(request: Requester, url: string): Promise<Response> {
  return request("/api/paste", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ url }).toString(),
  });
}

export function postAsScript(request: Requester, url: string): Promise<Response> {
  return request("/api/paste", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ url }).toString(),
  });
}

export async function paste(request: Requester, url: string): Promise<string> {
  const response = await postForm(request, url);
  expect(response.status).toBe(303);
  return madeId(response);
}

export function buttons(
  page: string,
): Array<{ readonly musicApp: string; readonly search: boolean; readonly href: string }> {
  return [...page.matchAll(/<a class="music-app music-app-([\w-]+)( is-search)?" href="([^"]+)"/gu)].map((match) => ({
    musicApp: match[1]!,
    search: match[2] !== undefined,
    href: match[3]!,
  }));
}

export async function listen(request: Requester, id: string): Promise<{ messages: unknown[]; closed: Promise<void> }> {
  const response = await request(`/s/${id}/live`, { headers: { Upgrade: "websocket" } });
  expect(response.status).toBe(101);
  return listenTo(response.webSocket!);
}

export async function seeded(): Promise<{ id: string; request: Requester }> {
  const { request, settled } = setup();
  const id = await paste(request, SPOTIFY_LINK);
  await settled();
  return { id, request };
}

export const sectionIds = (page: string) => [...page.matchAll(/<h[23] id="([^"]+)">/gu)].map((match) => match[1]);

export async function markdownOf(response: Response): Promise<string> {
  expect(response.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
  expect(response.headers.get("Vary")).toBe("Accept");
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(response.headers.get("Content-Signal")).toBe("search=yes, ai-input=yes, ai-train=yes");
  expect(response.headers.get("Content-Security-Policy")).toBeNull();
  const text = await response.text();
  expect(response.headers.get("X-Markdown-Tokens")).toBe(String(Math.floor(new TextEncoder().encode(text).length / 4)));
  expect(text.endsWith("\n")).toBe(true);
  return text;
}
