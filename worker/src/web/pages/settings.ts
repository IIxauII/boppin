import { CHANGE_PATH, changeDecision, SETTINGS_PATH, settingsPage } from "@boppin/website";
import { Hono } from "hono";
import type { Web } from "../types";
import { sendPage } from "./send-page";

export function settings(): Hono<Web> {
  const app = new Hono<Web>();
  app.get(SETTINGS_PATH, (c) => sendPage(c, settingsPage(c.get("reader"))));
  app.get(CHANGE_PATH, (c) => changeDecision(c.get("reader"), c.get("url")));
  return app;
}
