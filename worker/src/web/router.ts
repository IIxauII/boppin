import { Hono, type MiddlewareHandler } from "hono";
import { api } from "./api/api";
import { pages } from "./pages/pages";
import { readerOf } from "./request";
import type { RouterOptions, Web } from "./types";

/** One instance serves every request of the isolate, so it keeps no request state. */
export function createRouter(options: RouterOptions): {
  readonly fetch: (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;
} {
  const app = new Hono<Web>({ getPath: pathAsWritten });
  app.use(readOnce);
  app.route("/api", api(options));
  app.route("/", pages(options));
  // The first match builds one pattern from every route, about 3 ms of CPU. Here it counts towards start-up, as in
  // `warmUp`, and not towards the first request's 10 ms.
  app.router.match("GET", "/");
  return { fetch: (request, env, ctx) => Promise.resolve(app.fetch(request, env, ctx)) };
}

/**
 * Hono decodes an address and each part it hands on, so `/s/%41b3dE9xZ` would open a bop. With each `%` encoded once
 * more, its decoding gives back what was written.
 */
function pathAsWritten(request: Request): string {
  return new URL(request.url).pathname.replaceAll("%", "%25");
}

const readOnce: MiddlewareHandler<Web> = (c, next) => {
  const url = new URL(c.req.url);
  if (url.hostname.startsWith("www.")) return Promise.resolve(withoutWww(url));
  c.set("url", url);
  c.set("reader", readerOf(c.req.raw));
  return next();
};

function withoutWww(url: URL): Response {
  const bare = new URL(url);
  bare.hostname = url.hostname.slice(4);
  return new Response(null, {
    status: 308,
    headers: { Location: bare.toString(), "Cache-Control": "public, max-age=86400" },
  });
}
