import { expect } from "vitest";
import * as v from "valibot";
import { BOP_ANSWER, LIVE_MESSAGE } from "@boppin/bop";
import { MUSIC_APPS_ANSWER } from "@boppin/catalog";
import { REFUSAL_ANSWER, SUGGESTIONS_ANSWER } from "@boppin/paste";
import type { createRouter } from "../src/web/router";

type Router = ReturnType<typeof createRouter>;

const SCHEMAS: readonly (readonly [RegExp, v.GenericSchema])[] = [
  [/^\/api\/v1\/music-apps$/u, MUSIC_APPS_ANSWER],
  [/^\/api\/v1\/suggestions$/u, SUGGESTIONS_ANSWER],
  [/^\/api\/v1\/bops(?:\/[^/]+)?$/u, BOP_ANSWER],
  [/^\/api\/v1\/bops\/[^/]+\/live$/u, LIVE_MESSAGE],
];

/** Null for a page or a redirect. */
export function schemaOf(pathname: string, status: number): v.GenericSchema | null {
  if (!pathname.startsWith("/api/") || (status >= 300 && status < 400)) return null;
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
      if (schema !== null && response.webSocket === null && request.method !== "HEAD")
        expectExact(schema, await response.clone().json(), `${request.method} ${pathname}`);
      return response;
    },
  };
}
