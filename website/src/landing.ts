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
import { suggestionsData } from "./suggestions";
import { SUGGESTIONS_SCRIPT } from "./suggestions-script";
import { KEYBOARD_RIDE_SCRIPT } from "./first-screen";
import { LANDING_HEAD_SCRIPT } from "./record-landing";

/** A page names a source music app by its id alone; the Worker's entries for them carry how each is asked. */
export type SourceMusicAppsOnPage = readonly { readonly id: SourceMusicAppId }[];

/** `sourceMusicApps` are the switched-on ones: the page's description names them. */
export type LandingContext = {
  readonly origin: string;
  readonly language: Language;
  readonly sourceMusicApps: SourceMusicAppsOnPage;
} & LandingState;

/** A failed paste's `error` is in the reader's language; `englishError` is for the Markdown page, which stays English. */
type LandingState =
  | { readonly shows: "paste-box" }
  | {
      readonly shows: "paste-failed";
      readonly pasted: string;
      readonly error: string;
      readonly englishError: string;
    };

export function landingContext(
  request: Request,
  url: URL,
  sourceMusicApps: SourceMusicAppsOnPage,
  state: LandingState,
): LandingContext {
  return {
    origin: url.origin,
    language: readerLanguage(request.headers.get("Accept-Language")),
    sourceMusicApps,
    ...state,
  };
}

/**
 * The faders: drawn for boppin and copied from no icon set, so under the repository's licence. It is the
 * source the boppin apps' Settings buttons copy: a change here is copied there.
 */
const FADERS = trusted(
  '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<path d="M6 3.5v7.5M6 17.5v3M12 3.5v1.5M12 11.5v9M18 3.5v9M18 19v1.5"/>' +
    '<rect fill="currentColor" stroke="none" x="3" y="12" width="6" height="4" rx="1.3"/>' +
    '<rect fill="currentColor" stroke="none" x="9" y="6" width="6" height="4" rx="1.3"/>' +
    '<rect fill="currentColor" stroke="none" x="15" y="13.5" width="6" height="4" rx="1.3"/></svg>',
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
    body: html`<a class="settings-button round" href="${SETTINGS_PATH}" aria-label="${texts.settings}" title="${texts.settings}">${FADERS}</a>
<main class="wrap" id="main">
  <header class="hero">
    ${wordmark(language)}
  </header>
  ${pasteBox({ language, value, error })}
</main>
${deck()}`,
  };
}
