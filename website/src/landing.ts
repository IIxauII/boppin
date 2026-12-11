import { musicAppName } from "@boppin/catalog";
import { SETTINGS_PATH } from "./saved-music-app";
import { html, trusted } from "./html";
import { TEXTS, type Language } from "@boppin/texts/website";
import { readerLanguage } from "./accept";
import { deck, pageResponse, SITE_NAME, wordmark, type PageOptions } from "./layout";
import { landingMarkdown } from "./markdown-pages";
import { PASTE_BOX_SCRIPT, pasteBox, pasteBoxData } from "./paste-box";
import type { SourceMusicAppId } from "@boppin/paste";
import { pageScript } from "./scripts";
import { SUGGESTIONS_SCRIPT, suggestionsData } from "./suggestions";
import { KEYBOARD_RIDE_SCRIPT } from "./first-screen";
import { LANDING_HEAD_SCRIPT } from "./record-landing";

/** A page names a source music app by its id alone; the Worker's entries for them carry how each is asked. */
export type SourceMusicAppsOnPage = readonly { id: SourceMusicAppId }[];

/** `sourceMusicApps` are the switched-on ones: the page's description names them. */
export type LandingContext = { origin: string; language: Language; sourceMusicApps: SourceMusicAppsOnPage } & LandingState;

/** A failed paste's `error` is in the reader's language; `englishError` is for the Markdown page, which stays English. */
type LandingState = { shows: "paste-box" } | { shows: "paste-failed"; pasted: string; error: string; englishError: string };

export function landingContext(request: Request, url: URL, sourceMusicApps: SourceMusicAppsOnPage, state: LandingState): LandingContext {
  return { origin: url.origin, language: readerLanguage(request.headers.get("Accept-Language")), sourceMusicApps, ...state };
}

const GEAR = trusted(
  '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
);

/** Not `sourceMusicAppNames`: its "or" is English, which the markdown and the refusals keep. */
function musicAppList(language: Language, musicApps: SourceMusicAppsOnPage): string {
  const names = musicApps.map((musicApp) => musicAppName(musicApp.id));
  const last = names.pop();
  if (last === undefined) return "";
  return names.length === 0 ? last : TEXTS[language].orList({ list: names.join(", "), last });
}

const SCRIPT = pageScript(`${PASTE_BOX_SCRIPT}
${SUGGESTIONS_SCRIPT}
${KEYBOARD_RIDE_SCRIPT}
setup();`);

export function landingPage(context: LandingContext, status = 200): Response {
  return pageResponse(landingPageOptions(context), status);
}

/** Pure, so warm-up can run it. */
export function landingPageOptions(context: LandingContext): PageOptions {
  const { language } = context;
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
    viewTransition: { script: LANDING_HEAD_SCRIPT },
    data: { ...pasteBoxData(language), ...suggestionsData(language) },
    markdownMeta: {
      title: SITE_NAME,
      description: TEXTS.en.landingDescription({ musicApps: musicAppList("en", context.sourceMusicApps) }),
    },
    markdown: () => landingMarkdown(context, context.shows === "paste-failed" ? context.englishError : null),
    // No footer: Settings holds what it held, Privacy policy and terms among it.
    body: html`<a class="gear round" href="${SETTINGS_PATH}" aria-label="${texts.settings}" title="${texts.settings}">${GEAR}</a>
<main class="wrap" id="main">
  <header class="hero">
    ${wordmark(language)}
  </header>
  ${pasteBox({ language, value, error })}
</main>
${deck()}`,
  };
}
