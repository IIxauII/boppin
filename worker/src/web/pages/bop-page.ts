import { BOP_PAGE_FOLDER } from "@boppin/bop";
import { Refusal } from "@boppin/paste";
import { TEXTS } from "@boppin/texts/worker";
import { bopPageOutcome, messagePage, pageResponse, type Message, type Reader } from "@boppin/website";
import { Hono } from "hono";
import { pasteAndOpen, type OpenedBop } from "../../looks/paste-and-open";
import type { RouterOptions, Web } from "../types";
import { sendPage } from "./send-page";

const ADDRESS = `/${BOP_PAGE_FOLDER}/:id` as const;

export function bopPage({ looksFor }: Pick<RouterOptions, "looksFor">): Hono<Web> {
  const app = new Hono<Web>();
  // Both by name, as Hono ignores `strict: false` on an app that is mounted.
  for (const address of [ADDRESS, `${ADDRESS}/`] as const) {
    app.get(address, async (c) => {
      const reader = c.get("reader");
      const opened = await pasteAndOpen(looksFor(c.env), c.executionCtx).open(c.req.param("id"), !reader.previewBot);
      return sendPage(c, bopPageRoute(reader, c.get("url"), opened instanceof Refusal ? null : opened));
    });
  }
  return app;
}

export function bopPageRoute(reader: Reader, url: URL, opened: OpenedBop | null): Response {
  if (opened === null) return messagePage(reader.language, BOP_MISSING, 404);
  const outcome = bopPageOutcome(reader, url, opened.bop, opened.looking);
  return outcome instanceof Response ? outcome : pageResponse(outcome);
}

const BOP_MISSING: Message = (language) => ({
  title: TEXTS[language].bopMissingTitle,
  text: TEXTS[language].bopMissingText,
});
