import type { Language } from "@boppin/texts/website";
import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import { COLOURS } from "../rules/look";
import { STYLES } from "../styles/styles";
import { markupOf } from "./markup";

export const SITE_NAME = "boppin";

export interface OpenGraph {
  readonly title: string;
  readonly description: string;
  readonly image: string;
  readonly url: string;
  readonly type: "website" | "music.song";
}

export interface PageOptions {
  /** 200 when left out. */
  readonly status?: number;
  readonly language: Language;
  readonly title: string;
  readonly description: string;
  readonly bodyClass: string;
  readonly body: Child;
  readonly og?: OpenGraph;
  readonly noindex?: boolean;
  /** Our own code only: it is not escaped. */
  readonly script?: string;
  readonly data?: Readonly<Record<string, string>>;
  /** A function, so a browser's request spends none of its 10 ms of CPU on it. */
  readonly markdown: (origin: string) => string;
  readonly markdownMeta?: { readonly title: string; readonly description: string };
  /**
   * `script` goes in the head, as a `pagereveal` listener must be there before the page's first frame, and is our own
   * code only: it is not escaped.
   */
  readonly viewTransition?: { readonly script: string; readonly awaits?: string };
  readonly variesOn?: readonly string[];
  /** Only for a page that is the same for every reader of a language: the browser shows its own copy for an hour. */
  readonly kept?: boolean;
}

// The styles' Reduce Motion rule doesn't reach a view transition's pseudo-elements.
const VIEW_TRANSITION_OPT_IN = "@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}";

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

function ViewTransition({
  script,
  awaits,
  nonce,
}: Required<PageOptions>["viewTransition"] & { readonly nonce: string }) {
  return (
    <>
      <script nonce={nonce}>{raw(script)}</script>
      {/* Hono leaves `blocking` out of a <link>. */}
      {awaits !== undefined && raw(`<link rel="expect" href="#${awaits}" blocking="render">`)}
    </>
  );
}

function Head({ page, nonce }: { readonly page: PageOptions; readonly nonce: string }) {
  const { og, viewTransition } = page;
  return (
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
      <style nonce={nonce}>
        {raw(STYLES)}
        {viewTransition !== undefined && raw(VIEW_TRANSITION_OPT_IN)}
      </style>
      {viewTransition !== undefined && <ViewTransition {...viewTransition} nonce={nonce} />}
    </head>
  );
}

/** Routes go through `pageRenderer`: only the warm-up, which may not make random values, passes a fixed nonce. */
export function renderPage(page: PageOptions, nonce: string): string {
  const data = Object.fromEntries(
    Object.entries(page.data ?? {}).map(([key, value]: readonly [string, string]) => [`data-${key}`, value]),
  );
  return `<!doctype html>${markupOf(
    <html lang={page.language}>
      <Head page={page} nonce={nonce} />
      <body class={page.bodyClass} {...data}>
        {page.body}
        {page.script !== undefined && <script nonce={nonce}>{raw(page.script)}</script>}
      </body>
    </html>,
  )}`;
}
