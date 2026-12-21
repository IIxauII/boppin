import { messagePage, type Message } from "@boppin/website";
import { TEXTS } from "@boppin/texts/worker";
import { Hono } from "hono";
import { logUnhandled } from "../request";
import type { RouterOptions, Web } from "../types";
import { bopPage } from "./bop-page";
import { documents } from "./documents";
import { landing } from "./landing";
import { sendPage } from "./send-page";
import { settings } from "./settings";

const PAGE_MISSING: Message = (language) => ({
  title: TEXTS[language].pageMissingTitle,
  text: TEXTS[language].pageMissingText,
});
const FAILED: Message = (language) => ({ title: TEXTS[language].failedTitle, text: TEXTS[language].failedText });

export function pages(options: RouterOptions): Hono<Web> {
  const app = new Hono<Web>();
  app.onError((error: Readonly<Error>, c) => {
    logUnhandled(c.get("url"), error);
    return sendPage(c, messagePage(c.get("reader").language, FAILED, 500));
  });
  app.route("/", landing(options));
  app.route("/", settings());
  app.route("/", documents());
  app.route("/", bopPage(options));
  app.all("*", (c) =>
    c.req.method === "GET" || c.req.method === "HEAD"
      ? sendPage(c, messagePage(c.get("reader").language, PAGE_MISSING, 404))
      : new Response("Method not allowed", {
          status: 405,
          headers: { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
        }),
  );
  return app;
}
