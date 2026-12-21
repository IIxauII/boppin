import { landingRoute } from "@boppin/website";
import { Hono } from "hono";
import type { RouterOptions, Web } from "../types";

export function landing({ looksFor }: Pick<RouterOptions, "looksFor">): Hono<Web> {
  const app = new Hono<Web>();
  app.get("/", (c) => c.render(landingRoute(c.get("url"), c.get("reader"), looksFor(c.env).sourceMusicApps)));
  return app;
}
