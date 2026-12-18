// PROTOTYPE for #482, not production: one JSX layout for every page (renderPage in layout.ts).
import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import { SafeHtml } from "../html";
import { SITE_NAME, VIEW_TRANSITION_OPT_IN, type OpenGraph, type PageOptions } from "../layout";
import { COLOURS } from "../look";
import { STYLES } from "../styles";

function OpenGraphTags({ og }: { readonly og: OpenGraph }) {
  return (
    <>
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:type" content={og.type} />
      <meta property="og:title" content={og.title} />
      <meta property="og:description" content={og.description} />
      <meta property="og:image" content={og.image} />
      <meta property="og:url" content={og.url} />
      <meta name="twitter:card" content="summary" />
      <meta name="twitter:title" content={og.title} />
      <meta name="twitter:description" content={og.description} />
      <meta name="twitter:image" content={og.image} />
    </>
  );
}

/** Our own code only: JSX would escape it, which breaks it. */
function InlineScript({ code, nonce }: { readonly code: string; readonly nonce: string }) {
  return <script nonce={nonce} dangerouslySetInnerHTML={{ __html: code }} />;
}

type LayoutProps = { readonly page: PageOptions; readonly nonce: string; readonly children?: Child };

export function Layout({ page, nonce, children }: LayoutProps) {
  const { og, viewTransition, script } = page;
  const data = Object.fromEntries(
    Object.entries(page.data ?? {}).map(([key, value]: readonly [string, string]) => [`data-${key}`, value]),
  );
  return (
    <html lang={page.language}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>{page.title}</title>
        <meta name="description" content={page.description} />
        {page.noindex === true && <meta name="robots" content="noindex" />}
        <meta name="theme-color" content={COLOURS.light.bg} media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content={COLOURS.dark.bg} media="(prefers-color-scheme: dark)" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="icon" href="/favicon.ico" sizes="32x32" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        {og !== undefined && <OpenGraphTags og={og} />}
        <style
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: STYLES + (viewTransition === undefined ? "" : VIEW_TRANSITION_OPT_IN) }}
        />
        {viewTransition !== undefined && <InlineScript code={viewTransition.script} nonce={nonce} />}
        {/* Hono drops `blocking` from a <link>, so this one is written by hand. */}
        {viewTransition?.awaits !== undefined &&
          raw(`<link rel="expect" href="#${viewTransition.awaits}" blocking="render">`)}
      </head>
      <body class={page.bodyClass} {...data}>
        {children}
        {script !== undefined && <InlineScript code={script} nonce={nonce} />}
      </body>
    </html>
  );
}

/** Not async, so warm-up can call it: a component that returns a promise makes it throw. */
export function renderJsxPage(page: PageOptions, nonce: string): string {
  const markup = (
    <Layout page={page} nonce={nonce}>
      {page.body instanceof SafeHtml ? raw(page.body.value) : page.body}
    </Layout>
  ).toString();
  if (typeof markup !== "string") throw new TypeError("a page holds an async component");
  return `<!doctype html>${markup}`;
}
