// Not in `test/helpers.ts`: it imports the tests' lines, which build their answers here, so that would be a cycle.

export interface Recorded {
  readonly status?: number;
  readonly body?: string;
  readonly headers?: Readonly<Record<string, string>>;
}

export type Routes = Readonly<Record<string, Recorded | (() => Recorded)>>;

export function recordedResponse({ status = 200, body = "", headers = {} }: Recorded): Response {
  return new Response(body, { status, headers });
}
