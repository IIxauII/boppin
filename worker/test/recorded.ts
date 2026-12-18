// A module of its own: the tests' lines answer from it, and `helpers.ts` builds on those lines.

export interface Recorded {
  status?: number;
  body?: string;
  headers?: Record<string, string>;
}

export function recordedResponse({ status = 200, body = "", headers = {} }: Recorded): Response {
  return new Response(body, { status, headers });
}
