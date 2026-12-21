import { type Asked, inAskedFormat, pageRenderer } from "@boppin/website";
import type { Context, MiddlewareHandler } from "hono";
import { describe, logError } from "../../lib/log";
import type { Web } from "../types";

function asked(c: Context<Web>): Asked {
  const { origin, pathname } = c.get("url");
  return {
    accept: c.req.header("Accept") ?? null,
    origin,
    markdownFailed: (error) => {
      logError({ event: "markdown_failed", path: pathname, error: describe(error) });
    },
  };
}

export const setPageRenderer: MiddlewareHandler<Web> = (c, next) => {
  c.setRenderer(pageRenderer(asked(c)));
  return next();
};

/**
 * For a page not moved to JSX yet. Called by each route, not by a middleware: Hono copies the answer to a HEAD, and a
 * copy has lost its Markdown.
 */
export function sendPage(c: Context<Web>, page: Response): Response {
  return inAskedFormat(page, asked(c));
}
