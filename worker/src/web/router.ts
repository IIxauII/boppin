import { Hono, type MiddlewareHandler } from "hono";
import { api } from "./api/api";
import { pages } from "./pages/pages";
import { logUnhandled, readerOf } from "./request";
import type { RouterOptions, Web } from "./types";

/** One instance serves every request of the isolate, so it keeps no request state. */
export function createRouter(options: RouterOptions): {
  readonly fetch: (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;
} {
  const app = new Hono<Web>({ getPath: pathAsWritten });
  app.onError((error: Readonly<Error>, c) => {
    logUnhandled(new URL(c.req.url), error);
    return new Response("Internal server error", {
      status: 500,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
  app.use(readOnce);
  app.route("/api", api(options));
  app.route("/", pages(options));
  // The first match builds one pattern from every route, some ms of CPU that count towards start-up here, as in `warmUp`.
  app.router.match("GET", "/");
  return { fetch: (request, env, ctx) => Promise.resolve(app.fetch(request, env, ctx)) };
}

/** Hono decodes an address, so without each `%` encoded once more, `/s/%41b3dE9xZ` would be a bop's second address. */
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
