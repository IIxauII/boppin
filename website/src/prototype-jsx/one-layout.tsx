// PROTOTYPE for #482, not production: two ways to give every page one layout in a Hono app.
import { Hono } from "hono";
import type { Child } from "hono/jsx";
import { jsxRenderer } from "hono/jsx-renderer";
import { prefersMarkdown } from "../accept";
import { pageHeaders, newNonce, type PageOptions } from "../layout";
import { markdownResponse } from "../markdown";
import { SafeHtml } from "../html";
import { raw } from "hono/html";
import { Layout, renderJsxPage } from "./layout";

declare module "hono" {
  interface ContextRenderer {
    // One program has one c.render, so this types B, and A below needs casts.
    (page: PageOptions): Response | Promise<Response>;
  }
}

/** A: Hono's jsxRenderer. It knows only HTML, so Markdown is picked before it, in each handler. */
export function withJsxRenderer(page: PageOptions) {
  const app = new Hono<{ Variables: { nonce: string } }>();
  app.use(async (c, next) => {
    c.set("nonce", newNonce());
    await next();
  });
  app.use(
    jsxRenderer(
      ((props: { children?: Child; page: PageOptions }, c: { get: (name: "nonce") => string }) => (
        <Layout page={props.page} nonce={c.get("nonce")}>
          {props.children}
        </Layout>
      )) as never,
      { docType: "<!doctype html>" },
    ),
  );
  app.get("*", (c) => {
    if (prefersMarkdown(c.req.header("Accept") ?? null))
      return markdownResponse(page, page.markdown(new URL(c.req.url).origin), 200);
    for (const [name, value] of pageHeaders(page, c.get("nonce"))) c.header(name, value);
    const render = c.render as unknown as (body: Child, props: { page: PageOptions }) => Response;
    return render(page.body instanceof SafeHtml ? raw(page.body.value) : page.body, { page });
  });
  return app;
}

/** B: Hono's c.setRenderer over the plain layout: a handler returns `c.render(page)`, and one place picks the format. */
export function withOwnRenderer(page: PageOptions) {
  const app = new Hono();
  app.use(async (c, next) => {
    c.setRenderer((shown: PageOptions) => {
      if (prefersMarkdown(c.req.header("Accept") ?? null))
        return markdownResponse(shown, shown.markdown(new URL(c.req.url).origin), 200);
      const nonce = newNonce();
      return new Response(renderJsxPage(shown, nonce), { headers: pageHeaders(shown, nonce) });
    });
    await next();
  });
  app.get("*", (c) => c.render(page));
  return app;
}
