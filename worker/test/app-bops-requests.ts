import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterAll } from "vitest";
import type { Fetcher } from "../src/types";
import type { BopAnswer } from "../src/app-endpoints";
import { looksEnded } from "./bops";
import { HEALTHY, recordedFetcher, testRouter } from "./helpers";
import { expectSavedAnswer } from "./saved-answers";

// A file's last test can leave a look running, and one still running when its file ends fails the run.
afterAll(() => looksEnded());

export const ORIGIN = "https://boppin.de";

/** "Blade Runner Blues" by Vangelis on Deezer, the song the store listing's images show. */
export const BLADE_RUNNER_BLUES = "691099";

/** A share ID is random: a saved answer holds this one in its place, so it changes only when the answer does. */
export const SAVED_ID = "Ab3dE9xZ";

/** As a boppin app posts: `{text}` as JSON, from Germany. */
export function bopsRequest(body: string, headers: Readonly<Record<string, string>> = {}): Request {
  return new Request(`${ORIGIN}/api/v1/bops`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body,
    cf: { country: "DE" },
  });
}

export const textBody = (text: string) => JSON.stringify({ text });

export function readRequest(id: string, headers: Readonly<Record<string, string>> = {}): Request {
  return new Request(`${ORIGIN}/api/v1/bops/${id}`, { headers, cf: { country: "DE" } });
}

/** `settled` waits for the work each request left running after its answer (`ctx.waitUntil`). */
export function setup(
  fetcher: Fetcher = recordedFetcher(HEALTHY).fetch,
  options: Parameters<typeof testRouter>[1] = {},
): {
  post: (text: string) => Promise<Response>;
  read: (id: string, headers?: Readonly<Record<string, string>>) => Promise<Response>;
  settled: () => Promise<void>;
} {
  const router = testRouter(fetcher, options);
  const contexts: ExecutionContext[] = [];
  const send = (request: Request) => {
    const ctx = createExecutionContext();
    contexts.push(ctx);
    return router.fetch(request, env, ctx);
  };
  return {
    post: (text) => send(bopsRequest(textBody(text))),
    read: (id, headers) => send(readRequest(id, headers)),
    settled: async () => {
      await Promise.all(contexts.map((ctx) => waitOnExecutionContext(ctx)));
    },
  };
}

export async function save(path: string, response: Response, id: string, request = "POST /api/v1/bops"): Promise<void> {
  const body = (await response.clone().text()).replaceAll(id, SAVED_ID);
  await expectSavedAnswer(path, { request, country: "DE", response: new Response(body, { status: response.status }) });
}

export const linkOf = (answer: BopAnswer, id: string) => answer.bop.musicApps.find((musicApp) => musicApp.id === id);
