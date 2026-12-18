import { ARTWORK_SOURCES } from "@boppin/catalog";
import { TEXTS, type Language } from "@boppin/texts/website";
import { prefersMarkdown } from "./accept";
import type { Child } from "hono/jsx";
import { html, trusted, SafeHtml } from "./html";
import { renderJsxPage } from "./prototype-jsx/layout";
import { markdownResponse, mdLink, mdText } from "./markdown";
import { COLOURS, RECORD } from "./look";
import { STYLES } from "./styles";
import { WORDMARK_SHAPES, WORDMARK_VIEW_BOX } from "./wordmark";

export const SITE_NAME = "boppin";

const IMG_SRC = ["img-src", "'self'", "data:", ...ARTWORK_SOURCES].join(" ");

export function newNonce(): string {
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
  readonly body: SafeHtml | Child;
  /** PROTOTYPE #482: `?today` draws the page as main does. */
  readonly today?: boolean;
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
}

// The styles' Reduce Motion rule doesn't reach a view transition's pseudo-elements.
export const VIEW_TRANSITION_OPT_IN =
  "@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}";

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

const MIDDLE = RECORD.labelUnits / 2;
export const RECORD_LABEL = trusted(
  `<svg class="disc-label" viewBox="0 0 ${RECORD.labelUnits} ${RECORD.labelUnits}"><circle class="lbl-bg" cx="${MIDDLE}" cy="${MIDDLE}" r="${MIDDLE}"/>` +
    `<circle class="lbl-ring" cx="${MIDDLE}" cy="${MIDDLE}" r="${RECORD.labelRing}"/><path class="lbl-line" d="M${MIDDLE} ${MIDDLE - RECORD.labelLineFrom}v${RECORD.labelLineFrom - RECORD.labelLineTo}"/></svg>`,
);

export function record(label: SafeHtml): SafeHtml {
  return html`<div class="platter">${label}</div><div class="sheen"></div>`;
}

export function deck(): SafeHtml {
  return html`<div class="deck" aria-hidden="true"><div class="disc" data-spin>${record(RECORD_LABEL)}</div></div>`;
}

/** Routes go through `pageResponse`: only warm-up, which may not make random values, and tests pass a fixed nonce. */
export function renderPage(options: PageOptions, nonce: string): string {
  if (options.today !== true || !(options.body instanceof SafeHtml)) return renderJsxPage(options, nonce);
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

export function pageHeaders(options: PageOptions, nonce: string): Headers {
  const headers = new Headers();
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set(
    "Content-Security-Policy",
    [
      "default-src 'none'",
      `style-src 'nonce-${nonce}'`,
      `script-src 'nonce-${nonce}'`,
      IMG_SRC,
      // 'self' covers the Live links socket too: wss: on the same host.
      "connect-src 'self'",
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
  return headers;
}

export function pageResponse(options: PageOptions, status = 200): Response {
  const nonce = newNonce();
  const response = new Response(renderPage(options, nonce), { status, headers: pageHeaders(options, nonce) });
  PAGES.set(response, options);
  return response;
}

// Most pages are built without the request, so their options wait here for the router to pick the format.
const PAGES = new WeakMap<Response, PageOptions>();

export function inAskedFormat(request: Request, response: Response): Response {
  const options = PAGES.get(response);
  if (options === undefined || !prefersMarkdown(request.headers.get("Accept"))) return response;
  return markdownResponse(options, options.markdown(new URL(request.url).origin), response.status);
}

export type Message = (language: Language) => { readonly title: string; readonly text: string };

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
