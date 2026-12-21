import { BOP_PAGE_FOLDER } from "@boppin/bop";
import { Refusal } from "@boppin/paste";
import { bopPageOutcome, messagePage } from "@boppin/website";
import { Hono } from "hono";
import { pasteAndOpen } from "../../looks/paste-and-open";
import type { RouterOptions, Web } from "../types";

const ADDRESS = `/${BOP_PAGE_FOLDER}/:id` as const;

export function bopPage({ looksFor }: Pick<RouterOptions, "looksFor">): Hono<Web> {
  const app = new Hono<Web>();
  // Both by name, as Hono ignores `strict: false` on an app that is mounted.
  for (const address of [ADDRESS, `${ADDRESS}/`] as const) {
    app.get(address, async (c) => {
      const reader = c.get("reader");
      const opened = await pasteAndOpen(looksFor(c.env), c.executionCtx).open(c.req.param("id"), !reader.previewBot);
      return c.render(
        opened instanceof Refusal
          ? messagePage(reader.language, "bopMissing")
          : bopPageOutcome(reader, c.get("url"), opened.bop, opened.looking),
      );
    });
  }
  return app;
}
