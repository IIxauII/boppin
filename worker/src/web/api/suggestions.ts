import { SUGGESTIONS_ANSWER } from "@boppin/paste";
import { Hono } from "hono";
import { suggestionsFor } from "../../suggestions/suggestions";
import { visitorOf } from "../request";
import type { Api, RouterOptions } from "../types";
import { appAnswer } from "./answers";
import { bodyText } from "./body";
import { endpointName, only } from "./endpoint";

export function suggestions({ suggestFor }: Pick<RouterOptions, "suggestFor">): Hono<Api> {
  // The words come in the body, never in the address, which goes into the Worker's logs.
  const app = new Hono<Api>();
  app.all("/v1/suggestions", only("POST"), async (c) => {
    const text = (await bodyText(c.req.raw.body)) ?? "";
    const suggest = suggestFor(c.env, visitorOf(c.req.raw));
    return appAnswer(endpointName(c), SUGGESTIONS_ANSWER, await suggestionsFor(text, c.get("url").hostname, suggest));
  });
  return app;
}
