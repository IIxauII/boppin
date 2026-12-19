import { expect } from "vitest";
import * as v from "valibot";
import { BOP_ANSWER, BOP_PAGE_ENDPOINT_NAMES, BOPPIN_APP_LIVE_MESSAGE } from "@boppin/bop";
import { MUSIC_APPS_ANSWER } from "@boppin/catalog";
import { REFUSAL_ANSWER, SUGGESTIONS_ANSWER } from "@boppin/paste";
import { PASTE_ENDPOINT, SUGGESTION_ROWS_ENDPOINT } from "@boppin/website";
import type { createRouter } from "../src/router";

type Router = ReturnType<typeof createRouter>;

const WEBSITE_ENDPOINTS: ReadonlySet<string> = new Set([
  PASTE_ENDPOINT,
  SUGGESTION_ROWS_ENDPOINT,
  "/api/paste",
  "/api/suggest",
]);
const BOP_PAGE_ENDPOINTS = new RegExp(`^/api/v1/bop-pages/[^/]+/(?:${BOP_PAGE_ENDPOINT_NAMES.join("|")})$`, "u");

const SCHEMAS: readonly (readonly [RegExp, v.GenericSchema])[] = [
  [/^\/api\/v1\/music-apps$/u, MUSIC_APPS_ANSWER],
  [/^\/api\/v1\/suggestions$/u, SUGGESTIONS_ANSWER],
  [/^\/api\/v1\/bops(?:\/[^/]+)?$/u, BOP_ANSWER],
  [/^\/api\/v1\/bops\/[^/]+\/live$/u, BOPPIN_APP_LIVE_MESSAGE],
];

/** Null for a page and for boppin.de's own endpoints, whose answers have no schema. */
export function schemaOf(pathname: string, status: number): v.GenericSchema | null {
  if (!pathname.startsWith("/api/") || WEBSITE_ENDPOINTS.has(pathname) || BOP_PAGE_ENDPOINTS.test(pathname))
    return null;
  if (status >= 400) return REFUSAL_ANSWER;
  const schema = SCHEMAS.find(([address]) => address.test(pathname))?.[1];
  if (schema === undefined) throw new Error(`no schema for what ${pathname} answers`);
  return schema;
}

export function expectReadable(schema: v.GenericSchema, answer: unknown, which: string): unknown {
  const { issues, output } = v.safeParse(schema, answer);
  expect(issues, which).toBeUndefined();
  return output;
}

/** A schema's reader leaves out a field the schema doesn't name, and fills in an album or cover that is missing. */
export function expectExact(schema: v.GenericSchema, answer: unknown, which: string): void {
  expect(expectReadable(schema, answer, which), which).toStrictEqual(answer);
}

/** The messages on a socket are the listener's to check. */
export function withAnswersChecked(router: Router): Router {
  return {
    async fetch(request, env, ctx) {
      const response = await router.fetch(request, env, ctx);
      const { pathname } = new URL(request.url);
      const schema = schemaOf(pathname, response.status);
      if (schema !== null && response.webSocket === null)
        expectExact(schema, await response.clone().json(), `${request.method} ${pathname}`);
      return response;
    },
  };
}
