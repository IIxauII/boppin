import { privacyPage, supportPage } from "@boppin/website";
import { Hono } from "hono";
import type { Web } from "../types";
import { sendPage } from "./send-page";

export function documents(): Hono<Web> {
  const app = new Hono<Web>();
  app.get("/privacy", (c) => sendPage(c, privacyPage(c.get("reader").language)));
  app.get("/support", (c) => sendPage(c, supportPage(c.get("reader").language)));
  return app;
}
