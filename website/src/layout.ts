// Every page boppin sends is built here, so the CSP nonce and the nonce on the inline <style> and
// <script> are always the same, and every page has its markdown for a request that asks for it.

import { ARTWORK_SOURCES } from "@boppin/catalog";
import { TEXTS, type Language } from "@boppin/texts/website";
import { prefersMarkdown } from "./accept";
import { html, trusted, type SafeHtml } from "./html";
import { markdownResponse, mdLink, mdText } from "./markdown";
import { COLOURS, RECORD } from "./look";
import { STYLES } from "./styles";
import { WORDMARK_SHAPES, WORDMARK_VIEW_BOX } from "./wordmark";

export const SITE_NAME = "boppin";

const IMG_SRC = ["img-src", "'self'", "data:", ...ARTWORK_SOURCES].join(" ");

function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCodePoint(...bytes));
}

export interface OpenGraph {
  readonly title: string;
  readonly description: string;
  readonly image: string;
  readonly url: string;
  readonly type: "website" | "music.song";
}

export interface PageOptions {
  readonly language: Language;
  readonly title: string;
  readonly description: string;
  readonly bodyClass: string;
  readonly body: SafeHtml;
  readonly og?: OpenGraph;
  readonly noindex?: boolean;
  /** Our own code only: it is not escaped. */
  readonly script?: string;
  readonly data?: Readonly<Record<string, string>>;
  /**
   * A function, so a browser's request (nearly every one) spends none of its 10 ms of CPU on it.
   * `origin` is for pages built without one: an agent follows absolute links only.
   */
  readonly markdown: (origin: string) => string;
  /** The markdown's frontmatter for a page in another language, since markdown stays English. */
  readonly markdownMeta?: { readonly title: string; readonly description: string };
  /**
   * Opts the page into cross-document view transitions, without Reduce Motion only. `script` goes in
   * the head, as a `pagereveal` listener must be there before the page's first frame; our own code
   * only. `awaits` is the id of an element the first frame waits for, so a transition finds it.
   */
  readonly viewTransition?: { readonly script: string; readonly awaits?: string };
  /** Request headers the page's HTML depends on beyond `Accept` and `Accept-Language`, for its `Vary`. */
  readonly variesOn?: readonly string[];
}

// The pages' one rule that stops what moves with Reduce Motion doesn't reach a view
// transition's pseudo-elements, so a page opts in only without it.
const VIEW_TRANSITION_OPT_IN = "@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}";

const LOGO = trusted(
  `<svg viewBox="${WORDMARK_VIEW_BOX}" aria-hidden="true" focusable="false">${WORDMARK_SHAPES}</svg>`,
);

// YouTube's Developer Policies III.A.2 ask for the privacy policy to be easy to reach at all times.
export function privacyLink(language: Language): SafeHtml {
  return html`<a href="/privacy">${TEXTS[language].privacyTitle}</a>`;
}

export function wordmark(language: Language): SafeHtml {
  return html`<a class="wordmark" href="/" aria-label="${TEXTS[language].homeLink}">${LOGO}</a>`;
}

// The short line is what shows the label turning.
const MIDDLE = RECORD.labelUnits / 2;
export const RECORD_LABEL = trusted(
  `<svg class="disc-label" viewBox="0 0 ${RECORD.labelUnits} ${RECORD.labelUnits}"><circle class="lbl-bg" cx="${MIDDLE}" cy="${MIDDLE}" r="${MIDDLE}"/>` +
    `<circle class="lbl-ring" cx="${MIDDLE}" cy="${MIDDLE}" r="${RECORD.labelRing}"/><path class="lbl-line" d="M${MIDDLE} ${MIDDLE - RECORD.labelLineFrom}v${RECORD.labelLineFrom - RECORD.labelLineTo}"/></svg>`,
);

// The sheen stays still over the turning platter so the dust the script draws glints as it passes,
// which is what shows the black vinyl turning.
export function record(label: SafeHtml): SafeHtml {
  return html`<div class="platter">${label}</div><div class="sheen"></div>`;
}

// `RECORD` in scripts.ts speeds it up under the pointer, while a paste converts, and on click
// (which toggles `spinning`).
export function deck(): SafeHtml {
  return html`<div class="deck" aria-hidden="true"><div class="disc" data-spin>${record(RECORD_LABEL)}</div></div>`;
}

/**
 * Routes go through `pageResponse`, which puts the same nonce in the CSP. Only warm-up (which may
 * not make random values) and tests call this with a fixed nonce.
 */
export function renderPage(options: PageOptions, nonce: string): string {
  const og = options.og;
  const data = Object.entries(options.data ?? {}).map(
    ([key, value]: readonly [string, string]) => html` data-${trusted(key)}="${value}"`,
  );
  return html`<!doctype html>
<html lang="${options.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${options.title}</title>
<meta name="description" content="${options.description}">
${options.noindex === true ? trusted('<meta name="robots" content="noindex">') : ""}
<meta name="theme-color" content="${COLOURS.light.bg}" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="${COLOURS.dark.bg}" media="(prefers-color-scheme: dark)"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${
  og === undefined
    ? ""
    : html`<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:type" content="${og.type}">
<meta property="og:title" content="${og.title}">
<meta property="og:description" content="${og.description}">
<meta property="og:image" content="${og.image}">
<meta property="og:url" content="${og.url}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${og.title}">
<meta name="twitter:description" content="${og.description}">
<meta name="twitter:image" content="${og.image}">`
}
<style nonce="${nonce}">${trusted(STYLES)}${options.viewTransition === undefined ? "" : trusted(VIEW_TRANSITION_OPT_IN)}</style>
${options.viewTransition === undefined ? "" : html`<script nonce="${nonce}">${trusted(options.viewTransition.script)}</script>`}
${options.viewTransition?.awaits === undefined ? "" : html`<link rel="expect" href="#${options.viewTransition.awaits}" blocking="render">`}
</head>
<body class="${options.bodyClass}"${data}>
${options.body}
${options.script === undefined ? "" : html`<script nonce="${nonce}">${trusted(options.script)}</script>`}
</body>
</html>`.value;
}

export function pageResponse(options: PageOptions, status = 200): Response {
  const nonce = newNonce();
  const headers = new Headers();
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set(
    "Content-Security-Policy",
    [
      "default-src 'none'",
      `style-src 'nonce-${nonce}'`,
      `script-src 'nonce-${nonce}'`,
      IMG_SRC,
      // The landing script posts the paste box and asks for Suggestions with fetch; a bop page
      // opens its Live links socket ('self' covers wss: on the same host) and fetches its links.
      "connect-src 'self'",
      // Without JavaScript, the paste form itself posts the paste.
      "form-action 'self'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ].join("; "),
  );
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // Pages depend on the reader's cookie, so shared caches must not keep them.
  headers.set("Cache-Control", "private, no-store");
  headers.set("Vary", ["Accept", "Accept-Language", ...(options.variesOn ?? [])].join(", "));
  const response = new Response(renderPage(options, nonce), { status, headers });
  PAGES.set(response, options);
  return response;
}

// Pages are built deep in their routes, most of them without the request. Remembering each page's
// options here lets the Worker's router.ts pick the format once, for every page, instead of every route and page
// builder taking the request only to pass it down.
const PAGES = new WeakMap<Response, PageOptions>();

export function inAskedFormat(request: Request, response: Response): Response {
  const options = PAGES.get(response);
  if (options === undefined || !prefersMarkdown(request.headers.get("Accept"))) return response;
  return markdownResponse(options, options.markdown(new URL(request.url).origin), response.status);
}

export type Message = (language: Language) => { readonly title: string; readonly text: string };

/**
 * A page such as the 404 page, in the reader's language. Its markdown stays English, as every
 * page's does, so the message is asked for in each language it is written in.
 */
export function messagePage(language: Language, message: Message, status: number): Response {
  const { title, text } = message(language);
  return pageResponse(
    {
      language,
      title: `${title} · ${SITE_NAME}`,
      description: TEXTS[language].sitePitch,
      bodyClass: "plain",
      noindex: true,
      markdownMeta: { title: `${message("en").title} · ${SITE_NAME}`, description: TEXTS.en.sitePitch },
      markdown: (origin) => {
        const english = message("en");
        return `# ${mdText(english.title)}\n\n${mdText(english.text)}\n\n${mdLink(TEXTS.en.convertSongLink, `${origin}/`)}`;
      },
      body: html`<main class="message">
  ${wordmark(language)}
  <h1>${title}</h1>
  <p>${text}</p>
  <a class="btn primary" href="/">${TEXTS[language].convertSongLink}</a>
</main>
<footer class="foot">${privacyLink(language)}</footer>
${deck()}`,
    },
    status,
  );
}
