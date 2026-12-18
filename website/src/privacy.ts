// Change this page, and LAST_UPDATED, whenever boppin starts storing, reading or sending something
// new about its reader: a cookie, browser storage, a value a boppin app keeps on the device or
// sends, a log line, a new service that receives data. It says only what concerns the reader, not
// how boppin works: what a bop holds is no part of it. Its texts are the privacy… ones in
// libs/texts, in both languages, and neither language is the binding one. It covers YouTube's
// Developer Policies III.A.1 and III.A.2 and the GDPR's information duties.

import { TEXTS, type Language } from "@boppin/texts/website";
import { CONTACT, TRACKER } from "./contact";
import { html, link, withMarkup, type SafeHtml } from "./html";
import { pageResponse, privacyLink, SITE_NAME, wordmark } from "./layout";
import { docMarkdown } from "./markdown";

const LAST_UPDATED = new Date("2026-12-15T00:00:00Z");

// en-GB for "2 December 2026": plain "en" writes the American "December 2, 2026".
const DATE_LOCALES: Record<Language, string> = { en: "en-GB", de: "de-DE" };

type Texts = (typeof TEXTS)[Language];

const EMAIL = link(`mailto:${CONTACT}`, CONTACT);

const contactSection = (t: Texts): SafeHtml =>
  html`<h2 id="contact">${t.privacyContactHeading}</h2>
  <p>${withMarkup(t.privacyContactWhat, { email: EMAIL, tracker: link(TRACKER, t.privacyTrackerLink) })}</p>`;

const keptSection = (t: Texts): SafeHtml =>
  html`<h2 id="what">${t.privacyKeptHeading}</h2>
  <p>${t.privacyKeptWhat}</p>

  <h3 id="logs">${t.privacyLogsHeading}</h3>
  <p>${t.privacyLogsWhat}</p>

  <h3 id="country">${t.privacyCountryHeading}</h3>
  <p>${t.privacyCountryWhat}</p>

  <h3 id="saved-music-app">${t.privacyCookieHeading}</h3>
  <p>${withMarkup(t.privacyCookieWhat, { cookieName: html`<code>saved-music-app</code>` })}</p>
  <p>${withMarkup(t.privacyCookieAsked, { asked: html`<code>asked</code>` })}</p>
  <p>${t.privacyCookieRemove}</p>

  <h3 id="pasted">${t.privacyPastedHeading}</h3>
  <p>${t.privacyPastedWhat}</p>

  <h3 id="cover-art">${t.privacyCoverArtHeading}</h3>
  <p>${t.privacyCoverArtWhat}</p>`;

const recipientsSection = (t: Texts): SafeHtml =>
  html`<h2 id="recipients">${t.privacyRecipientsHeading}</h2>
  <ul>
    <li>${t.privacyRecipientsCloudflare}</li>
    <li>${t.privacyRecipientsMusicApps}</li>
    <li>${withMarkup(t.privacyRecipientsYoutube, { googlePrivacyPolicy: link("https://www.google.com/policies/privacy", t.privacyGooglePolicyLink) })}</li>
    <li>${t.privacyRecipientsLeaving}</li>
  </ul>`;

const rightsSection = (t: Texts): SafeHtml =>
  html`<h2 id="rights">${t.privacyRightsHeading}</h2>
  <p>${t.privacyRightsWhat}</p>
  <p>${withMarkup(t.privacyRightsHow, { email: EMAIL })}</p>
  <p>${t.privacyRightsComplain}</p>`;

const termsSection = (t: Texts): SafeHtml =>
  html`<h2 id="terms">${t.privacyTermsHeading}</h2>
  <p>${withMarkup(t.privacyTermsWhat, { youtubeTerms: link("https://www.youtube.com/t/terms", t.privacyYoutubeTermsLink) })}</p>`;

function body(language: Language): SafeHtml {
  const t = TEXTS[language];
  const date = new Intl.DateTimeFormat(DATE_LOCALES[language], {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(LAST_UPDATED);
  return html`<main class="doc-wrap">
  ${wordmark(language)}
  <h1>${t.privacyTitle}</h1>
  <p class="updated">${t.privacyUpdated({ date })}</p>
  <p>${t.privacyIntro}</p>

  ${contactSection(t)}

  ${keptSection(t)}

  ${recipientsSection(t)}

  ${rightsSection(t)}

  ${termsSection(t)}
</main>
<footer class="foot">
  ${wordmark(language)}
  <a href="/">${t.shareBopLink}</a>
  ${privacyLink(language)}
</footer>`;
}

/** The markdown stays English, as every page's does. */
export function privacyPage(language: Language): Response {
  const t = TEXTS[language];
  return pageResponse({
    language,
    title: `${t.privacyTitle} · ${SITE_NAME}`,
    description: t.privacyDescription,
    bodyClass: "doc",
    body: body(language),
    markdownMeta: { title: `${TEXTS.en.privacyTitle} · ${SITE_NAME}`, description: TEXTS.en.privacyDescription },
    markdown: () => docMarkdown(body("en").value),
  });
}
