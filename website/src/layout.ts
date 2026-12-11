// Every page boppin sends is built here, so the CSP nonce and the nonce on the inline <style> and
// <script> are always the same, and every page has its markdown for a request that asks for it.

import { ARTWORK_SOURCES } from "@boppin/catalog";
import { TEXTS, type Language } from "@boppin/texts/website";
import { prefersMarkdown } from "./accept";
import { html, trusted, type SafeHtml } from "./html";
import { markdownResponse, mdLink, mdText } from "./markdown";
import { STYLES } from "./styles";

export const SITE_NAME = "boppin";

const IMG_SRC = ["img-src", "'self'", "data:", ...ARTWORK_SOURCES].join(" ");

function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

export interface OpenGraph {
  title: string;
  description: string;
  image: string;
  url: string;
  type: "website" | "music.song";
}

export interface PageOptions {
  language: Language;
  title: string;
  description: string;
  bodyClass: string;
  body: SafeHtml;
  og?: OpenGraph;
  noindex?: boolean;
  /** Our own code only: it is not escaped. */
  script?: string;
  data?: Record<string, string>;
  /**
   * A function, so a browser's request (nearly every one) spends none of its 10 ms of CPU on it.
   * `origin` is for pages built without one: an agent follows absolute links only.
   */
  markdown: (origin: string) => string;
  /** The markdown's frontmatter for a page in another language, since markdown stays English. */
  markdownMeta?: { title: string; description: string };
  /**
   * Opts the page into cross-document view transitions, without Reduce Motion only. `script` goes in
   * the head, as a `pagereveal` listener must be there before the page's first frame; our own code
   * only. `awaits` is the id of an element the first frame waits for, so a transition finds it.
   */
  viewTransition?: { script: string; awaits?: string };
}

// The pages' one rule that turns every animation off with Reduce Motion doesn't reach a view
// transition's pseudo-elements, so a page opts in only without it.
const VIEW_TRANSITION_OPT_IN = "@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}";

/**
 * Geist Bold (SIL OFL), outlined so it looks the same whatever the device's fonts. The i's dot is a
 * record with its grooves cut out, so it stays one colour. 1000 units to the em, baseline at y=0.
 */
const LOGO = trusted(
  '<svg viewBox="0 -838 3030 988" aria-hidden="true" focusable="false"><path d="M308 12q-56 0-97-24-42-24-65-67l-3 79h-143v-710h150v250q21-37 62-62 41-26 96-26 68 0 118 35 50 34 78 97 27 63 27 148 0 85-27 148-28 63-78 98-50 34-118 34zm-42-115q50 0 81-43 30-44 30-122 0-78-30-121-30-44-80-44-37 0-63 20-27 19-40 56-14 37-14 89 0 51 14 88 13 37 40 57 26 20 62 20zm561 115q-82 0-143-34-61-35-95-98-34-63-34-148 0-85 34-147 34-63 95-98 61-35 143-35 82 0 143 35 61 35 95 98 34 62 34 147 0 85-34 148-34 63-95 98-61 34-143 34zm0-115q56 0 87-43 31-44 31-122 0-78-31-121-31-44-87-44-56 0-87 44-31 43-31 121 0 78 31 122 31 43 87 43zm325 253v-686h144l2 81q20-39 54-62 45-31 105-31 75 0 125 37 50 37 76 101 25 63 25 142 0 78-25 142-26 64-76 101-51 37-126 37-39 0-73-14-34-15-58-41-14-14-23-31v224zm263-253q53 0 84-44 30-44 30-121 0-77-30-121-31-44-84-44-35 0-60 19-26 18-39 55-14 37-14 91 0 54 14 91 13 37 39 56 25 18 60 18zm321 253v-686h144l2 81q20-39 54-62 45-31 105-31 75 0 125 37 50 37 76 101 25 63 25 142 0 78-25 142-26 64-76 101-51 37-126 37-39 0-73-14-34-15-58-41-14-14-23-31v224zm263-253q53 0 84-44 30-44 30-121 0-77-30-121-31-44-84-44-35 0-60 19-26 18-39 55-14 37-14 91 0 54 14 91 13 37 39 56 25 18 60 18zm552 103v-536h135l3 87q7-17 17-31 24-36 61-52 37-16 81-16 58 0 99 25 40 25 62 71 21 45 21 107v345h-150v-295q0-43-7-73-7-30-25-45-18-16-50-16-47 0-72 35-25 34-25 99v295zm-231 0v-536h150v536z"/>' +
    '<path fill-rule="evenodd" d="M2275-718a120 120 0 1 0 240 0a120 120 0 1 0-240 0zm20 0a100 100 0 1 0 200 0a100 100 0 1 0-200 0zm6 0a94 94 0 1 0 188 0a94 94 0 1 0-188 0zm28 0a66 66 0 1 0 132 0a66 66 0 1 0-132 0zm8 0a58 58 0 1 0 116 0a58 58 0 1 0-116 0zm34 0a24 24 0 1 0 48 0a24 24 0 1 0-48 0z"/></svg>',
);

// YouTube's Developer Policies III.A.2 ask for the privacy policy to be easy to reach at all times.
export function privacyLink(language: Language): SafeHtml {
  return html`<a href="/privacy">${TEXTS[language].privacyTitle}</a>`;
}

export function wordmark(language: Language): SafeHtml {
  return html`<a class="wordmark" href="/" aria-label="${TEXTS[language].homeLink}">${LOGO}</a>`;
}

// The short line is what shows the label turning.
export const RECORD_LABEL = trusted(
  '<svg class="disc-label" viewBox="0 0 200 200"><circle class="lbl-bg" cx="100" cy="100" r="100"/>' +
    '<circle class="lbl-ring" cx="100" cy="100" r="84"/><path class="lbl-line" d="M100 30v34"/></svg>',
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
  const data = Object.entries(options.data ?? {}).map(([key, value]) => html` data-${trusted(key)}="${value}"`);
  return html`<!doctype html>
<html lang="${options.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${options.title}</title>
<meta name="description" content="${options.description}">
${options.noindex === true ? trusted('<meta name="robots" content="noindex">') : ""}
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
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
  headers.set("Vary", "Accept, Accept-Language");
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

export type Message = (language: Language) => { title: string; text: string };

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
