import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { SongRow, SuggestionsAnswer } from "@boppin/paste";
import { expect } from "vitest";
import { recordedFetcher, testRouter, type Routes } from "../helpers";

export const ORIGIN = "https://boppin.test";

export const BLINDING_LIG = "https://api.deezer.com/search?q=blinding%20lig&limit=5";

export const BLINDING_LIGHTS = "https://api.deezer.com/search?q=blinding%20lights&limit=5";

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
  const post = (path: string, text: string, visitor: string) =>
    request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": visitor },
      body: JSON.stringify({ text }),
    });
  /** The local limiter keeps its counts for the whole run, so each call is a visitor's of its own unless named. */
  const suggest = (words: string, visitor: string = crypto.randomUUID()) => post("/api/v1/suggestions", words, visitor);
  const settled = () => Promise.all(contexts.map((ctx) => waitOnExecutionContext(ctx)));
  return {
    suggest,
    submit: (text: string) => post("/api/v1/bops", text, crypto.randomUUID()),
    request,
    settled,
    calls: fake.calls,
    logged,
  };
}

export async function songs(response: Response): Promise<readonly SongRow[]> {
  expect(response.status).toBe(200);
  return (await response.json<SuggestionsAnswer>()).songs;
}
