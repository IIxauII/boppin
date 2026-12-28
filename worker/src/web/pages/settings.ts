import { bopPagePath, SHARE_ID_PATTERN } from "@boppin/bop";
import { CHANGE_PATH, changeDecision, SETTINGS_PATH, settingsPage, type WithoutPage } from "@boppin/website";
import { Hono } from "hono";
import { isCrossSite, methodNotAllowed } from "../request";
import type { Web } from "../types";

function crossSiteChange(url: URL): WithoutPage {
  if (url.searchParams.has("asked")) return { status: 204 };
  const id = url.searchParams.get("id");
  const back = id !== null && SHARE_ID_PATTERN.test(id) ? bopPagePath(id) : SETTINGS_PATH;
  return { status: 302, redirect: back };
}

export function settings(): Hono<Web> {
  const app = new Hono<Web>();
  app.get(SETTINGS_PATH, (c) => c.render(settingsPage(c.get("reader"))));
  app.all(CHANGE_PATH, (c) => {
    if (c.req.method !== "GET") return methodNotAllowed("GET");
    const url = c.get("url");
    return c.render(isCrossSite(c.req.raw) ? crossSiteChange(url) : changeDecision(c.get("reader"), url));
  });
  return app;
}
