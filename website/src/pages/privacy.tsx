// YouTube's Developer Policies III.A.1 and III.A.2 and the GDPR's information duties ask for this page, so change it
// and LAST_UPDATED whenever boppin, its apps and logs included, starts storing, reading or sending something new about
// its reader.

import type { Language } from "@boppin/texts/website";
import type { PageOptions } from "../components/layout";
import { Email } from "../components/page-parts";
import { withElements } from "../components/with-elements";
import { TRACKER } from "../rules/contact";
import { documentPage, type SectionProps } from "./document";

const LAST_UPDATED = new Date("2026-12-22T00:00:00Z");

// en-GB for "2 December 2026": plain "en" writes the American "December 2, 2026".
const DATE_LOCALES: Record<Language, string> = { en: "en-GB", de: "de-DE" };

function Contact({ t }: Pick<SectionProps, "t">) {
  return (
    <>
      <h2 id="contact">{t.privacyContactHeading}</h2>
      <p>
        {withElements(t.privacyContactWhat, {
          email: <Email />,
          tracker: <a href={TRACKER}>{t.privacyTrackerLink}</a>,
        })}
      </p>
    </>
  );
}

function Kept({ t }: Pick<SectionProps, "t">) {
  return (
    <>
      <h2 id="what">{t.privacyKeptHeading}</h2>
      <p>{t.privacyKeptWhat}</p>

      <h3 id="logs">{t.privacyLogsHeading}</h3>
      <p>{t.privacyLogsWhat}</p>

      <h3 id="country">{t.privacyCountryHeading}</h3>
      <p>{t.privacyCountryWhat}</p>

      <h3 id="saved-music-app">{t.privacyCookieHeading}</h3>
      <p>{withElements(t.privacyCookieWhat, { cookieName: <code>saved-music-app</code> })}</p>
      <p>{withElements(t.privacyCookieAsked, { asked: <code>asked</code> })}</p>
      <p>{t.privacyCookieRemove}</p>

      <h3 id="pasted">{t.privacyPastedHeading}</h3>
      <p>{t.privacyPastedWhat}</p>
      <p>{t.privacySongLinkSentWhat}</p>

      <h3 id="cover-art">{t.privacyCoverArtHeading}</h3>
      <p>{t.privacyCoverArtWhat}</p>
    </>
  );
}

function Recipients({ t }: Pick<SectionProps, "t">) {
  return (
    <>
      <h2 id="recipients">{t.privacyRecipientsHeading}</h2>
      <ul>
        <li>{t.privacyRecipientsCloudflare}</li>
        <li>{t.privacyRecipientsMusicApps}</li>
        <li>
          {withElements(t.privacyRecipientsYoutube, {
            googlePrivacyPolicy: <a href="https://www.google.com/policies/privacy">{t.privacyGooglePolicyLink}</a>,
          })}
        </li>
        <li>{t.privacyRecipientsLeaving}</li>
      </ul>
    </>
  );
}

function Rights({ t }: Pick<SectionProps, "t">) {
  return (
    <>
      <h2 id="rights">{t.privacyRightsHeading}</h2>
      <p>{t.privacyRightsWhat}</p>
      <p>{withElements(t.privacyRightsHow, { email: <Email /> })}</p>
      <p>{t.privacyRightsComplain}</p>
    </>
  );
}

function Terms({ t }: Pick<SectionProps, "t">) {
  return (
    <>
      <h2 id="terms">{t.privacyTermsHeading}</h2>
      <p>
        {withElements(t.privacyTermsWhat, {
          youtubeTerms: <a href="https://www.youtube.com/t/terms">{t.privacyYoutubeTermsLink}</a>,
        })}
      </p>
    </>
  );
}

function Sections({ t, language }: SectionProps) {
  const date = new Intl.DateTimeFormat(DATE_LOCALES[language], {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(LAST_UPDATED);
  return (
    <>
      <p class="updated">{t.privacyUpdated({ date })}</p>
      <p>{t.privacyIntro}</p>
      <Contact t={t} />
      <Kept t={t} />
      <Recipients t={t} />
      <Rights t={t} />
      <Terms t={t} />
    </>
  );
}

export function privacyPage(language: Language): PageOptions {
  return documentPage("privacy", language, Sections);
}
