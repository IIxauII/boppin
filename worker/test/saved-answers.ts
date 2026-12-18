import { expect } from "vitest";

/** What the request was and what the Worker answered: the form the website's and the boppin apps' tests read. */
export interface SavedAnswer {
  /** Method and path, as `GET /api/v1/music-apps`. */
  readonly request: string;
  /** The country Cloudflare gave the request, when the answer depends on it. */
  readonly country?: string;
  readonly status: number;
  readonly body: unknown;
}

/**
 * vitest's file snapshot does the writing, so `-u` rewrites a changed saved answer on purpose. It
 * resolves from the calling test file, not this one, so `../${path}` holds only for tests in `test/`.
 */
export async function expectSavedAnswer(
  path: string,
  { request, country, response }: { readonly request: string; readonly country?: string; readonly response: Response },
): Promise<void> {
  const saved: SavedAnswer = {
    request,
    ...(country === undefined ? {} : { country }),
    status: response.status,
    body: await response.json(),
  };
  await expectSaved(path, saved);
}

/** One message a socket got, in place of an answer: a socket's messages have no status. */
export interface SavedMessage {
  /** Method and path, the bop's ID as `<id>`: `GET /api/v1/bops/<id>/live`. */
  readonly request: string;
  readonly message: unknown;
}

export async function expectSavedMessage(path: string, saved: SavedMessage): Promise<void> {
  await expectSaved(path, saved);
}

async function expectSaved(path: string, saved: SavedAnswer | SavedMessage): Promise<void> {
  await expect(`${JSON.stringify(saved, null, 2)}\n`).toMatchFileSnapshot(`../${path}`, `the saved answer ${path}`);
}
