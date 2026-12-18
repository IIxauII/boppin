// Not in `test/helpers.ts`: it imports the tests' lines, whose answers are built here, so that would be an
// import cycle.

export interface Recorded {
  readonly status?: number;
  readonly body?: string;
  readonly headers?: Readonly<Record<string, string>>;
}

/** What each address answers, by how it starts. */
export type Routes = Readonly<Record<string, Recorded | (() => Recorded)>>;

export function recordedResponse({ status = 200, body = "", headers = {} }: Recorded): Response {
  return new Response(body, { status, headers });
}
