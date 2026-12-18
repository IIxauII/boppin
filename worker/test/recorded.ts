// Not in `test/helpers.ts`: it imports the tests' lines, whose answers are built here, so that would be an
// import cycle.

export interface Recorded {
  status?: number;
  body?: string;
  headers?: Record<string, string>;
}

export function recordedResponse({ status = 200, body = "", headers = {} }: Recorded): Response {
  return new Response(body, { status, headers });
}
