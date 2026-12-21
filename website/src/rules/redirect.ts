import { NOT_KEPT } from "./cache-control";

export interface Redirect {
  readonly status: 301 | 302;
  readonly redirect: string;
  readonly cookie?: string;
  /** Seconds. Left out when where it goes can depend on the reader's cookie, so no shared cache may keep it. */
  readonly publicFor?: number;
}

interface NothingToShow {
  readonly status: 204;
  readonly cookie?: string;
}

/** What a route answers with when it shows no page. */
export type WithoutPage = Redirect | NothingToShow;

export function redirect(to: string, cookie?: string): Redirect {
  return { status: 302, redirect: to, ...(cookie === undefined ? {} : { cookie }) };
}

export function responseWithoutPage(answer: WithoutPage): Response {
  const headers = new Headers({ "Cache-Control": NOT_KEPT });
  if (answer.cookie !== undefined) headers.set("Set-Cookie", answer.cookie);
  if ("redirect" in answer) {
    headers.set("Location", answer.redirect);
    if (answer.publicFor !== undefined) headers.set("Cache-Control", `public, max-age=${answer.publicFor}`);
  }
  return new Response(null, { status: answer.status, headers });
}
