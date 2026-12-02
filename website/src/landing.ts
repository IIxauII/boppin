import { musicAppName } from "@boppin/catalog";
import { landingDecision, type LandingView, type QuietLandingView } from "./saved-music-app";
import { html, type SafeHtml } from "./html";
import { TEXTS } from "@boppin/texts/website";
import { deck, pageResponse, privacyLink, SITE_NAME, wordmark, type PageOptions } from "./layout";
import { landingMarkdown } from "./markdown-pages";
import { noticeText } from "./notice";
import { PASTE_BOX_SCRIPT, pasteBox } from "./paste-box";
import { sourceMusicAppNames, type SourceMusicAppId } from "@boppin/paste";
import { pageScript } from "./scripts";
import { SUGGESTIONS_SCRIPT } from "./suggestions";

/** A page names a source music app by its id alone; the Worker's entries for them carry how each is asked. */
export type SourceMusicAppsOnPage = readonly { id: SourceMusicAppId }[];

/** `sourceMusicApps` are the switched-on ones: the page's description names them. */
export type LandingContext = { origin: string; sourceMusicApps: SourceMusicAppsOnPage } & (
  | { shows: "paste-box"; savedMusicAppView: LandingView }
  | { shows: "paste-failed"; pasted: string; error: string; englishError: string; savedMusicAppView: QuietLandingView }
);

/** A failed paste's `error` is in the reader's language; `englishError` is for the Markdown page, which stays English. */
type LandingState = { shows: "paste-box" } | { shows: "paste-failed"; pasted: string; error: string; englishError: string };

export function landingContext(request: Request, url: URL, sourceMusicApps: SourceMusicAppsOnPage, state: LandingState): LandingContext {
  const page = { origin: url.origin, sourceMusicApps };
  // One branch per state, so each gets its own landingDecision overload: a failed paste shows no notice.
  return state.shows === "paste-box"
    ? { ...page, ...state, savedMusicAppView: landingDecision(request, url, state.shows) }
    : { ...page, ...state, savedMusicAppView: landingDecision(request, url, state.shows) };
}

// Plain links in a <details>, so it works without JavaScript.
function changeMenu(menu: NonNullable<LandingView["changeMenu"]>): SafeHtml {
  return html`<details class="switch"><summary>Change</summary><ul aria-label="Open links in">${menu.switchTo.map(
    (entry) => html`<li><a href="${entry.url}" rel="nofollow">${musicAppName(entry.musicApp)}</a></li>`,
  )}<li><a href="${menu.askEachTimeUrl}" rel="nofollow">Ask each time</a></li></ul></details>`;
}

const SCRIPT = pageScript(`${PASTE_BOX_SCRIPT}
${SUGGESTIONS_SCRIPT}
setup();`);

export function landingPage(context: LandingContext, status = 200): Response {
  return pageResponse(landingPageOptions(context), status);
}

/** Pure, so warm-up can run it. */
export function landingPageOptions(context: LandingContext): PageOptions {
  const { savedMusicAppView } = context;
  const value = context.shows === "paste-failed" ? context.pasted : "";
  const error = context.shows === "paste-failed" ? context.error : null;
  return {
    language: "en",
    title: SITE_NAME,
    description: `Paste a song link from ${sourceMusicAppNames(context.sourceMusicApps)}, or type a song's name, and get one short link that opens in every music app.`,
    bodyClass: "landing",
    og: {
      type: "website",
      title: SITE_NAME,
      description: TEXTS.en.sitePitch,
      image: `${context.origin}/og.png`,
      url: `${context.origin}/`,
    },
    script: SCRIPT,
    markdown: () => landingMarkdown(context, context.shows === "paste-failed" ? context.englishError : null),
    body: html`<main class="wrap" id="main">
  <header class="hero">
    ${wordmark("en")}
  </header>
  ${pasteBox({ value, error, autofocus: true })}
  ${noticeText(savedMusicAppView.notice)}
</main>
<footer class="foot">
  ${privacyLink("en")}
  ${
    savedMusicAppView.savedMusicApp === null || savedMusicAppView.changeMenu === null
      ? ""
      : html`<span>Links open in ${musicAppName(savedMusicAppView.savedMusicApp)}</span>${changeMenu(savedMusicAppView.changeMenu)}`
  }
</footer>
${deck()}`,
  };
}
