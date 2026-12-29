import { CHANGE_PATH, changeDecision, SETTINGS_PATH, settingsPage } from "@boppin/website";
import { Hono } from "hono";
import { methodNotAllowed } from "../request";
import type { Web } from "../types";

export function settings(): Hono<Web> {
  const app = new Hono<Web>();
  app.get(SETTINGS_PATH, (c) => c.render(settingsPage(c.get("reader"))));
  app.all(CHANGE_PATH, (c) => {
    if (c.req.method !== "GET") return methodNotAllowed("GET");
    return c.render(changeDecision(c.get("reader"), c.get("url")));
  });
  return app;
}
