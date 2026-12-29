import { BOP_ANSWER, SHARE_ID_PATTERN } from "@boppin/bop";
import { Refusal, refused } from "@boppin/paste";
import { Hono } from "hono";
import { LIVE_ADDRESS } from "../../bops/live-messages";
import { pasteAndOpen } from "../../looks/paste-and-open";
import { visitorOf } from "../request";
import type { Api, RouterOptions } from "../types";
import { appAnswer, bopAnswer, refusalAnswer } from "./answers";
import { bodyText } from "./body";
import { endpointName, only } from "./endpoint";

export function bops({ pasteAllowed }: Pick<RouterOptions, "pasteAllowed">): Hono<Api> {
  const app = new Hono<Api>();
  app.all("/v1/bops", only("POST"), async (c) => {
    if (!(await pasteAllowed(c.env, visitorOf(c.req.raw)))) throw refused("pasteLimit");
    const text = await bodyText(c.req.raw.body);
    if (text === null) throw refused("pasteTooLong");
    const { hostname, origin } = c.get("url");
    const pasted = await pasteAndOpen(c.get("parts"), c.executionCtx).paste(text, hostname);
    if (pasted instanceof Refusal) throw pasted;
    const answer = bopAnswer(pasted.bop, await pasted.looking(), origin, c.get("reader").country);
    const headers = {
      "X-Boppin-Cache": pasted.cached ? "HIT" : "MISS",
      "X-Boppin-Upstream-Calls": String(pasted.upstreamCalls),
    };
    return appAnswer(endpointName(c), BOP_ANSWER, answer, { headers });
  });

  app.all("/v1/bops/:id", only("GET"), async (c) => {
    const { country, previewBot } = c.get("reader");
    const opened = await pasteAndOpen(c.get("parts"), c.executionCtx).open(c.req.param("id"), !previewBot);
    if (opened instanceof Refusal) throw opened;
    return appAnswer(endpointName(c), BOP_ANSWER, bopAnswer(opened.bop, opened.looking, c.get("url").origin, country));
  });

  app.all(LIVE_ADDRESS, only("GET"), async (c) => {
    const origin = c.req.header("Origin");
    if (origin !== undefined && origin !== c.get("url").origin)
      return refusalAnswer(endpointName(c), refused("noSuchEndpoint"), [], { status: 403 });
    const id = c.req.param("id");
    if (!SHARE_ID_PATTERN.test(id)) throw refused("noSuchBop");
    if (c.req.header("Upgrade")?.toLowerCase() !== "websocket")
      return refusalAnswer(endpointName(c), refused("noSuchEndpoint"), [], {
        status: 426,
        headers: { Upgrade: "websocket" },
      });
    const response = await c.get("parts").store.connect(id, c.req.raw);
    if (response.status === 404) throw refused("noSuchBop");
    if (response.status === 503) return refusalAnswer(endpointName(c), refused("lookFailed"), [], { status: 503 });
    return response;
  });
  return app;
}
