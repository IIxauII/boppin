import { messagePage } from "@boppin/website";
import { Hono } from "hono";
import { logUnhandled } from "../request";
import type { RouterOptions, Web } from "../types";
import { bopPage } from "./bop-page";
import { documents } from "./documents";
import { landing } from "./landing";
import { setPageRenderer } from "./send-page";
import { settings } from "./settings";

export function pages(options: RouterOptions): Hono<Web> {
  const app = new Hono<Web>();
  app.onError((error: Readonly<Error>, c) => {
    logUnhandled(c.get("url"), error);
    return c.render(messagePage(c.get("reader").language, "failed"));
  });
  app.use(setPageRenderer);
  app.route("/", landing(options));
  app.route("/", settings());
  app.route("/", documents());
  app.route("/", bopPage(options));
  app.all("*", (c) =>
    c.req.method === "GET" || c.req.method === "HEAD"
      ? c.render(messagePage(c.get("reader").language, "pageMissing"))
      : new Response("Method not allowed", {
          status: 405,
          headers: { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
        }),
  );
  return app;
}
