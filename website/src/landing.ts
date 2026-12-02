import { musicAppName } from "@boppin/catalog";
import { landingDecision, type LandingView, type QuietLandingView } from "./saved-music-app";
import { html, type SafeHtml } from "./html";
import { TEXTS, type Language } from "@boppin/texts/website";
import { readerLanguage } from "./accept";
import { deck, pageResponse, privacyLink, SITE_NAME, wordmark, type PageOptions } from "./layout";
import { landingMarkdown } from "./markdown-pages";
import { noticeText } from "./notice";
import { PASTE_BOX_SCRIPT, pasteBox, pasteBoxData } from "./paste-box";
import type { SourceMusicAppId } from "@boppin/paste";
import { pageScript } from "./scripts";
import { SUGGESTIONS_SCRIPT, suggestionsData } from "./suggestions";

/** A page names a source music app by its id alone; the Worker's entries for them carry how each is asked. */
export type SourceMusicAppsOnPage = readonly { id: SourceMusicAppId }[];

/** `sourceMusicApps` are the switched-on ones: the page's description names them. */
export type LandingContext = { origin: string; language: Language; sourceMusicApps: SourceMusicAppsOnPage } & (
  | { shows: "paste-box"; savedMusicAppView: LandingView }
  | { shows: "paste-failed"; pasted: string; error: string; englishError: string; savedMusicAppView: QuietLandingView }
);

/** A failed paste's `error` is in the reader's language; `englishError` is for the Markdown page, which stays English. */
type LandingState = { shows: "paste-box" } | { shows: "paste-failed"; pasted: string; error: string; englishError: string };

export function landingContext(request: Request, url: URL, sourceMusicApps: SourceMusicAppsOnPage, state: LandingState): LandingContext {
  const page = { origin: url.origin, language: readerLanguage(request.headers.get("Accept-Language")), sourceMusicApps };
  // One branch per state, so each gets its own landingDecision overload: a failed paste shows no notice.
  return state.shows === "paste-box"
    ? { ...page, ...state, savedMusicAppView: landingDecision(request, url, state.shows) }
    : { ...page, ...state, savedMusicAppView: landingDecision(request, url, state.shows) };
}

// Plain links in a <details>, so it works without JavaScript.
function changeMenu(language: Language, menu: NonNullable<LandingView["changeMenu"]>): SafeHtml {
  const texts = TEXTS[language];
  return html`<details class="switch"><summary>${texts.changeMusicApp}</summary><ul aria-label="${texts.changeMenuLabel}">${menu.switchTo.map(
    (entry) => html`<li><a href="${entry.url}" rel="nofollow">${musicAppName(entry.musicApp)}</a></li>`,
  )}<li><a href="${menu.askEachTimeUrl}" rel="nofollow">${texts.askEachTime}</a></li></ul></details>`;
}

/** Not `sourceMusicAppNames`: its "or" is English, which the markdown and the refusals keep. */
function musicAppList(language: Language, musicApps: SourceMusicAppsOnPage): string {
  const names = musicApps.map((musicApp) => musicAppName(musicApp.id));
  const last = names.pop();
  if (last === undefined) return "";
  return names.length === 0 ? last : TEXTS[language].orList({ list: names.join(", "), last });
}

const SCRIPT = pageScript(`${PASTE_BOX_SCRIPT}
${SUGGESTIONS_SCRIPT}
setup();`);

export function landingPage(context: LandingContext, status = 200): Response {
  return pageResponse(landingPageOptions(context), status);
}

/** Pure, so warm-up can run it. */
export function landingPageOptions(context: LandingContext): PageOptions {
  const { savedMusicAppView, language } = context;
  const texts = TEXTS[language];
  const value = context.shows === "paste-failed" ? context.pasted : "";
  const error = context.shows === "paste-failed" ? context.error : null;
  return {
    language,
    title: SITE_NAME,
    description: texts.landingDescription({ musicApps: musicAppList(language, context.sourceMusicApps) }),
    bodyClass: "landing",
    og: {
      type: "website",
      title: SITE_NAME,
      description: texts.sitePitch,
      image: `${context.origin}/og.png`,
      url: `${context.origin}/`,
    },
    script: SCRIPT,
    data: { ...pasteBoxData(language), ...suggestionsData(language) },
    markdownMeta: {
      title: SITE_NAME,
      description: TEXTS.en.landingDescription({ musicApps: musicAppList("en", context.sourceMusicApps) }),
    },
    markdown: () => landingMarkdown(context, context.shows === "paste-failed" ? context.englishError : null),
    body: html`<main class="wrap" id="main">
  <header class="hero">
    ${wordmark(language)}
  </header>
  ${pasteBox({ language, value, error, autofocus: true })}
  ${noticeText(savedMusicAppView.notice, language)}
</main>
<footer class="foot">
  ${privacyLink(language)}
  ${
    savedMusicAppView.savedMusicApp === null || savedMusicAppView.changeMenu === null
      ? ""
      : html`<span>${texts.linksOpenIn({ musicApp: musicAppName(savedMusicAppView.savedMusicApp) })}</span>${changeMenu(language, savedMusicAppView.changeMenu)}`
  }
</footer>
${deck()}`,
  };
}
