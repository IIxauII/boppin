import { landingRoute } from "@boppin/website";
import { Hono } from "hono";
import type { RouterOptions, Web } from "../types";
import { sendPage } from "./send-page";

export function landing({ looksFor }: Pick<RouterOptions, "looksFor">): Hono<Web> {
  const app = new Hono<Web>();
  app.get("/", (c) => sendPage(c, landingRoute(c.get("url"), c.get("reader"), looksFor(c.env).sourceMusicApps)));
  return app;
}
