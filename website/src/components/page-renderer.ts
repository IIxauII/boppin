import { ARTWORK_SOURCES } from "@boppin/catalog";
import { prefersMarkdown } from "../rules/accept";
import { cacheControl } from "../rules/cache-control";
import { responseWithoutPage, type WithoutPage } from "../rules/redirect";
import { type PageOptions, renderPage } from "./layout";
import { markdownResponse } from "./markdown";

const IMG_SRC = ["img-src", "'self'", "data:", ...ARTWORK_SOURCES].join(" ");

export interface Asked {
  readonly accept: string | null;
  readonly origin: string;
  readonly markdownFailed: (error: unknown) => void;
}

/** The Worker sets it with Hono's `c.setRenderer`. */
export function pageRenderer(asked: Asked): (answer: PageOptions | WithoutPage) => Response {
  return (answer) =>
    "body" in answer ? (markdownIfAsked(answer, asked) ?? htmlResponse(answer)) : responseWithoutPage(answer);
}

function markdownIfAsked(page: PageOptions, { accept, origin, markdownFailed }: Asked): Response | null {
  if (!prefersMarkdown(accept)) return null;
  try {
    return markdownResponse(page, page.markdown(origin));
  } catch (error) {
    markdownFailed(error);
    return null;
  }
}

function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCodePoint(...bytes));
}

function htmlResponse(page: PageOptions): Response {
  const nonce = newNonce();
  return new Response(renderPage(page, nonce), { status: page.status ?? 200, headers: pageHeaders(page, nonce) });
}

function pageHeaders(page: PageOptions, nonce: string): Headers {
  const headers = new Headers();
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set(
    "Content-Security-Policy",
    [
      "default-src 'none'",
      `style-src 'nonce-${nonce}'`,
      `script-src 'nonce-${nonce}'`,
      IMG_SRC,
      // 'self' covers the Live links socket too: wss: on the same host.
      "connect-src 'self'",
      "form-action 'self'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ].join("; "),
  );
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // Never for shared caches: a page can depend on the reader's cookie, and its nonce is for one reader alone.
  headers.set("Cache-Control", cacheControl(page.kept));
  headers.set("Vary", ["Accept", "Accept-Language", ...(page.variesOn ?? [])].join(", "));
  return headers;
}

// A page not moved to JSX yet is built without the request, so its options wait here for the route to pick the format.
const PAGES = new WeakMap<Response, PageOptions>();

export function pageResponse(page: PageOptions): Response {
  const response = htmlResponse(page);
  PAGES.set(response, page);
  return response;
}

export function inAskedFormat(response: Response, asked: Asked): Response {
  const page = PAGES.get(response);
  return page === undefined ? response : (markdownIfAsked(page, asked) ?? response);
}
