// The support address both stores show. Apple requires one with a way to get in touch. Its texts are
// the support… ones in libs/texts, in both languages.

import { TEXTS, type Language } from "@boppin/texts/website";
import { CONTACT, TRACKER } from "./contact";
import { html, link, withMarkup, type SafeHtml } from "./html";
import { pageResponse, privacyLink, SITE_NAME, wordmark } from "./layout";
import { docMarkdown } from "./markdown";

function body(language: Language): SafeHtml {
  const t = TEXTS[language];
  return html`<main class="doc-wrap">
  ${wordmark(language)}
  <h1>${t.supportTitle}</h1>

  <h2 id="share-sheet">${t.supportShareSheetHeading}</h2>
  <p>${t.supportShareSheetWhat}</p>

  <h2 id="wrong-song">${t.supportWrongSongHeading}</h2>
  <p>${t.supportWrongSongWhat}</p>

  <h2 id="wrong-music-app">${t.supportWrongMusicAppHeading}</h2>
  <p>${t.supportWrongMusicAppWhat}</p>

  <h2 id="contact">${t.supportContactHeading}</h2>
  <p>${withMarkup(t.supportContactWhat, { email: link(`mailto:${CONTACT}`, CONTACT), tracker: link(TRACKER, t.supportTrackerLink) })}</p>
</main>
<footer class="foot">
  ${wordmark(language)}
  <a href="/">${t.shareBopLink}</a>
  ${privacyLink(language)}
</footer>`;
}

/** The markdown stays English, as every page's does. */
export function supportPage(language: Language): Response {
  const t = TEXTS[language];
  return pageResponse({
    language,
    title: `${t.supportTitle} · ${SITE_NAME}`,
    description: t.supportDescription,
    bodyClass: "doc",
    body: body(language),
    markdownMeta: { title: `${TEXTS.en.supportTitle} · ${SITE_NAME}`, description: TEXTS.en.supportDescription },
    markdown: () => docMarkdown(body("en").value),
  });
}
