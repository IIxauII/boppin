import { expect } from "vitest";

/** What the request was and what the Worker answered: the form the website's and the apps' tests read. */
export interface SavedAnswer {
  /** Method and path, as `GET /api/v1/music-apps`. */
  request: string;
  /** The country Cloudflare gave the request, when the answer depends on it. */
  country?: string;
  status: number;
  body: unknown;
}

/**
 * Writes the answer to its saved answer, or fails with the difference when it changed. `path` is
 * from the repo's root. vitest's file snapshot does the writing: `-u` rewrites a changed one on purpose.
 */
export async function expectSavedAnswer(path: string, { request, country, response }: { request: string; country?: string; response: Response }): Promise<void> {
  const saved: SavedAnswer = { request, ...(country === undefined ? {} : { country }), status: response.status, body: await response.json() };
  await expect(`${JSON.stringify(saved, null, 2)}\n`).toMatchFileSnapshot(`../../${path}`, `the saved answer ${path}`);
}
