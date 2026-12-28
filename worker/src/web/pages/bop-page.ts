import { BOP_PAGE_FOLDER, MUSIC_APP_PARAM } from "@boppin/bop";
import { Refusal } from "@boppin/paste";
import { bopPageOutcome, messagePage } from "@boppin/website";
import { Hono } from "hono";
import { pasteAndOpen } from "../../looks/paste-and-open";
import { isCrossSite } from "../request";
import type { RouterOptions, Web } from "../types";

const ADDRESS = `/${BOP_PAGE_FOLDER}/:id` as const;

function urlForOutcome(url: URL, mayMutate: boolean): URL {
  if (mayMutate || !url.searchParams.has(MUSIC_APP_PARAM)) return url;
  const clean = new URL(url);
  clean.searchParams.delete(MUSIC_APP_PARAM);
  return clean;
}

export function bopPage({ looksFor }: Pick<RouterOptions, "looksFor">): Hono<Web> {
  const app = new Hono<Web>();
  // Both by name, as Hono ignores `strict: false` on an app that is mounted.
  for (const address of [ADDRESS, `${ADDRESS}/`] as const) {
    app.get(address, async (c) => {
      const reader = c.get("reader");
      const isGet = c.req.method === "GET";
      const opened = await pasteAndOpen(looksFor(c.env), c.executionCtx).open(
        c.req.param("id"),
        isGet && !reader.previewBot,
      );
      const url = urlForOutcome(c.get("url"), isGet && !isCrossSite(c.req.raw));
      return c.render(
        opened instanceof Refusal
          ? messagePage(reader.language, "bopMissing")
          : bopPageOutcome(reader, url, opened.bop, opened.looking),
      );
    });
  }
  return app;
}
