import { Refusal, refused } from "@boppin/paste";
import { Hono } from "hono";
import { logUnhandled } from "../request";
import type { Api, RouterOptions } from "../types";
import { refusalAnswer } from "./answers";
import { bops } from "./bops";
import { endpointName } from "./endpoint";
import { musicAppList } from "./music-apps";
import { suggestions } from "./suggestions";

/** By address, such as `/api/v1/bops`. */
export const ENDED_VERSIONS: ReadonlySet<string> = new Set();

const ENDPOINT_VERSION = /^\/api\/v\d+\/[^/]+/u;

export function api(options: RouterOptions): Hono<Api> {
  const endedVersions = options.endedVersions ?? ENDED_VERSIONS;
  const app = new Hono<Api>();
  app.onError((error: Readonly<Error>, c) => {
    if (error instanceof Refusal) return refusalAnswer(endpointName(c), error, c.get("parts").sourceMusicApps);
    logUnhandled(c.get("url"), error);
    return refusalAnswer(endpointName(c), refused("lookFailed"), []);
  });
  app.use((c, next) => {
    const version = ENDPOINT_VERSION.exec(c.req.path)?.[0];
    if (version !== undefined && endedVersions.has(version))
      return Promise.resolve(refusalAnswer(version, refused("appTooOld"), []));
    c.set("parts", options.looksFor(c.env));
    return next();
  });
  app.route("/", musicAppList());
  app.route("/", bops(options));
  app.route("/", suggestions(options));
  // Not `notFound`, which Hono ignores on an app that is mounted. `/api` itself, which `*` takes too, is a page's.
  app.all("*", (c, next) =>
    c.req.path === "/api" ? next() : Promise.resolve(refusalAnswer(endpointName(c), refused("noSuchEndpoint"), [])),
  );
  return app;
}
