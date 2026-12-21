// Apple requires a support address with a way to get in touch, and both stores show this page as theirs.

import { TEXTS, type Language } from "@boppin/texts/website";
import { CONTACT, TRACKER } from "../rules/contact";
import { html, link, withMarkup, type SafeHtml } from "../components/html";
import { pageResponse, privacyLink, SITE_NAME, wordmark } from "../components/layout";
import { docMarkdown } from "../components/markdown";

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

export function supportPage(language: Language): Response {
  const t = TEXTS[language];
  return pageResponse({
    language,
    title: `${t.supportTitle} · ${SITE_NAME}`,
    description: t.supportDescription,
    bodyClass: "doc",
    kept: true,
    body: body(language),
    markdownMeta: { title: `${TEXTS.en.supportTitle} · ${SITE_NAME}`, description: TEXTS.en.supportDescription },
    markdown: () => docMarkdown(body("en").value),
  });
}
