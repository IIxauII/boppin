import { MUSIC_APPS_ANSWER } from "@boppin/catalog";
import { Hono } from "hono";
import type { Api } from "../types";
import { appAnswer, musicApps } from "./answers";
import { endpointName, only } from "./endpoint";

export function musicAppList(): Hono<Api> {
  const app = new Hono<Api>();
  app.all("/v1/music-apps", only("GET", "HEAD"), (c) =>
    appAnswer(endpointName(c), MUSIC_APPS_ANSWER, musicApps(c.get("reader").country)),
  );
  return app;
}
