import { inAskedFormat } from "@boppin/website";
import type { Context } from "hono";
import { describe, logError } from "../../lib/log";
import type { Web } from "../types";

/** Called by each route, not by a middleware: Hono copies the answer to a HEAD, and a copy has lost its Markdown. */
export function sendPage(c: Context<Web>, page: Response): Response {
  const { origin, pathname } = c.get("url");
  try {
    return inAskedFormat(page, { accept: c.req.header("Accept") ?? null, origin });
  } catch (error) {
    logError({ event: "markdown_failed", path: pathname, error: describe(error) });
    return page;
  }
}
