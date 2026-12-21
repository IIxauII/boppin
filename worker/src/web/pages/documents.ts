import { privacyPage, supportPage } from "@boppin/website";
import { Hono } from "hono";
import type { Web } from "../types";

export function documents(): Hono<Web> {
  const app = new Hono<Web>();
  app.get("/privacy", (c) => c.render(privacyPage(c.get("reader").language)));
  app.get("/support", (c) => c.render(supportPage(c.get("reader").language)));
  return app;
}
