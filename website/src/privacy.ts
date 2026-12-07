// Change this page, and LAST_UPDATED, whenever boppin starts storing, reading or sending something
// new: a cookie, browser storage, a new field in a bop or a log line, a new service that receives
// data. Its texts are the privacy… ones in libs/texts, in both languages, and neither language is
// the binding one. It covers YouTube's Developer Policies III.A.1 and III.A.2 and the GDPR's
// information duties.

import { TEXTS, type Language } from "@boppin/texts/website";
import { escapeHtml, html, trusted, type SafeHtml } from "./html";
import { pageResponse, privacyLink, SITE_NAME, wordmark } from "./layout";
import { docMarkdown } from "./markdown";

const LAST_UPDATED = new Date("2026-12-02T00:00:00Z");
const CONTACT = "boppin@boppin.de";

// en-GB for "2 December 2026": plain "en" writes the American "December 2, 2026".
const DATE_LOCALES: Record<Language, string> = { en: "en-GB", de: "de-DE" };

/**
 * A text whose values are markup, such as a link: the text is escaped, the markup is not. Each
 * value is first a marker of NUL characters, which no text holds and escaping leaves alone.
 */
function withMarkup<Value extends string>(text: (values: Record<Value, string>) => string, markup: Record<Value, SafeHtml>): SafeHtml {
  const names = Object.keys(markup) as Value[];
  const markers = Object.fromEntries(names.map((name) => [name, `\u0000${name}\u0000`])) as Record<Value, string>;
  return trusted(escapeHtml(text(markers)).replace(/\u0000([A-Za-z0-9]+)\u0000/g, (marker, name: string) => (markup as Record<string, SafeHtml>)[name]?.value ?? marker));
}

function link(href: string, text: string): SafeHtml {
  return html`<a href="${href}">${text}</a>`;
}

function body(language: Language): SafeHtml {
  const t = TEXTS[language];
  const date = new Intl.DateTimeFormat(DATE_LOCALES[language], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(LAST_UPDATED);
  return html`<main class="doc-wrap">
  ${wordmark(language)}
  <h1>${t.privacyTitle}</h1>
  <p class="updated">${t.privacyUpdated({ date })}</p>
  <p>${t.privacyIntro}</p>

  <h2 id="what">${t.privacyKeptHeading}</h2>

  <h3 id="saved-music-app">${t.privacyCookieHeading}</h3>
  <p>${withMarkup(t.privacyCookieWhat, { cookieName: html`<code>saved-music-app</code>`, appExample: html`<code>spotify</code>` })}</p>
  <p>${t.privacyCookieRemove}</p>
  <p>${t.privacyCookieWhy}</p>

  <h3 id="bops">${t.privacyBopsHeading}</h3>
  <p>${t.privacyBopsWhat}</p>
  <p>${t.privacyBopsKept}</p>
  <p>${t.privacyBopsWhy}</p>

  <h3 id="song-search">${t.privacySearchHeading}</h3>
  <p>${t.privacySearchWhat}</p>
  <p>${t.privacySearchWhy}</p>

  <h3 id="country">${t.privacyCountryHeading}</h3>
  <p>${t.privacyCountryWhat}</p>
  <p>${t.privacyCountryWhy}</p>

  <h3 id="logs">${t.privacyLogsHeading}</h3>
  <p>${t.privacyLogsWhat}</p>
  <p>${t.privacyLogsWhy}</p>

  <h3 id="cover-art">${t.privacyCoverArtHeading}</h3>
  <p>${t.privacyCoverArtWhat}</p>

  <h2 id="youtube">${t.privacyYoutubeHeading}</h2>
  <p>${withMarkup(t.privacyYoutubeWhat, { googlePrivacyPolicy: link("https://www.google.com/policies/privacy", t.privacyGooglePolicyLink) })}</p>

  <h2 id="recipients">${t.privacyRecipientsHeading}</h2>
  <ul>
    <li>${t.privacyRecipientsCloudflare}</li>
    <li>${t.privacyRecipientsMusicApps}</li>
    <li>${t.privacyRecipientsLeaving}</li>
  </ul>

  <h2 id="rights">${t.privacyRightsHeading}</h2>
  <p>${t.privacyRightsWhat}</p>
  <p>${t.privacyRightsComplain}</p>

  <h2 id="contact">${t.privacyContactHeading}</h2>
  <p>${withMarkup(t.privacyContactWhat, { email: link(`mailto:${CONTACT}`, CONTACT) })}</p>

  <h2 id="terms">${t.privacyTermsHeading}</h2>
  <p>${withMarkup(t.privacyTermsWhat, { youtubeTerms: link("https://www.youtube.com/t/terms", t.privacyYoutubeTermsLink) })}</p>

  <h2 id="changes">${t.privacyChangesHeading}</h2>
  <p>${t.privacyChangesWhat}</p>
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
