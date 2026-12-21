import { musicAppName } from "@boppin/catalog";
import { SETTINGS_PATH } from "../rules/saved-music-app";
import { TEXTS, type Language } from "@boppin/texts/website";
import { SITE_NAME, type PageOptions } from "../components/layout";
import { drawnOnce } from "../components/markup";
import { DECK, Wordmark } from "../components/page-parts";
import { pageResponse } from "../components/page-renderer";
import { landingMarkdown } from "./markdown-pages";
import { PasteBox, pasteBoxData } from "../components/paste-box";
import type { SourceMusicAppId } from "@boppin/paste";
import { SUGGESTION_TEMPLATES, suggestionsData } from "../components/suggestions";
import { SCRIPTS } from "../built-scripts";

export type SourceMusicAppsOnPage = readonly { readonly id: SourceMusicAppId }[];

export interface LandingContext {
  readonly origin: string;
  readonly language: Language;
  readonly sourceMusicApps: SourceMusicAppsOnPage;
}

/** Drawn for boppin and copied from no icon set, so under the repository's licence. */
const FADERS = drawnOnce(
  <svg
    viewBox="0 0 24 24"
    width="21"
    height="21"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path d="M6 3.5v7.5M6 17.5v3M12 3.5v1.5M12 11.5v9M18 3.5v9M18 19v1.5" />
    <rect fill="currentColor" stroke="none" x="3" y="12" width="6" height="4" rx="1.3" />
    <rect fill="currentColor" stroke="none" x="9" y="6" width="6" height="4" rx="1.3" />
    <rect fill="currentColor" stroke="none" x="15" y="13.5" width="6" height="4" rx="1.3" />
  </svg>,
);

/** Not `sourceMusicAppNames`: its "or" is English, which the markdown and the refusals keep. */
function musicAppList(language: Language, musicApps: SourceMusicAppsOnPage): string {
  const names = musicApps.map((musicApp) => musicAppName(musicApp.id));
  const last = names.pop();
  if (last === undefined) return "";
  return names.length === 0 ? last : TEXTS[language].orList({ list: names.join(", "), last });
}

export function landingPage(context: LandingContext): Response {
  return pageResponse(landingPageOptions(context));
}

/** Pure, so warm-up can run it. */
export function landingPageOptions(context: LandingContext): PageOptions {
  const { language } = context;
  const texts = TEXTS[language];
  return {
    language,
    title: SITE_NAME,
    description: texts.landingDescription({ musicApps: musicAppList(language, context.sourceMusicApps) }),
    bodyClass: "landing",
    kept: true,
    og: {
      type: "website",
      title: SITE_NAME,
      description: texts.sitePitch,
      image: `${context.origin}/og.png`,
      url: `${context.origin}/`,
    },
    script: SCRIPTS.landing,
    viewTransition: { script: SCRIPTS.landingHead },
    data: { ...pasteBoxData(language), ...suggestionsData(language) },
    markdownMeta: {
      title: SITE_NAME,
      description: TEXTS.en.landingDescription({ musicApps: musicAppList("en", context.sourceMusicApps) }),
    },
    markdown: () => landingMarkdown(context),
    // No footer: Settings holds the Privacy policy and terms.
    body: (
      <>
        <a class="settings-button round" href={SETTINGS_PATH} aria-label={texts.settings} title={texts.settings}>
          {FADERS}
        </a>
        <main class="wrap" id="main">
          <header class="hero">
            <Wordmark language={language} />
          </header>
          <PasteBox language={language} />
          {SUGGESTION_TEMPLATES}
        </main>
        {DECK}
      </>
    ),
  };
}
