import { expect } from "vitest";

export interface SavedAnswer {
  readonly request: string;
  readonly country?: string;
  readonly status: number;
  readonly body: unknown;
}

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

export interface SavedMessage {
  readonly request: string;
  readonly message: unknown;
}

export async function expectSavedMessage(path: string, saved: SavedMessage): Promise<void> {
  await expectSaved(path, saved);
}

async function expectSaved(path: string, saved: SavedAnswer | SavedMessage): Promise<void> {
  // vitest resolves the path from the calling test file, not this one, so `../` holds only for tests in `test/`.
  await expect(`${JSON.stringify(saved, null, 2)}\n`).toMatchFileSnapshot(`../${path}`, `the saved answer ${path}`);
}
