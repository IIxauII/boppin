// Apple requires a support address with a way to get in touch, and both stores show this page as theirs.

import { TEXTS, type Language } from "@boppin/texts/website";
import { type PageOptions, SITE_NAME } from "../components/layout";
import { docMarkdown } from "../components/markdown";
import { markupOf } from "../components/markup";
import { Foot, Wordmark } from "../components/page-parts";
import { withElements } from "../components/with-elements";
import { CONTACT, TRACKER } from "../rules/contact";

function Body({ language }: { readonly language: Language }) {
  const t = TEXTS[language];
  return (
    <>
      <main class="doc-wrap">
        <Wordmark language={language} />
        <h1>{t.supportTitle}</h1>

        <h2 id="share-sheet">{t.supportShareSheetHeading}</h2>
        <p>{t.supportShareSheetWhat}</p>

        <h2 id="wrong-song">{t.supportWrongSongHeading}</h2>
        <p>{t.supportWrongSongWhat}</p>

        <h2 id="wrong-music-app">{t.supportWrongMusicAppHeading}</h2>
        <p>{t.supportWrongMusicAppWhat}</p>

        <h2 id="contact">{t.supportContactHeading}</h2>
        <p>
          {withElements(t.supportContactWhat, {
            email: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>,
            tracker: <a href={TRACKER}>{t.supportTrackerLink}</a>,
          })}
        </p>
      </main>
      <Foot language={language} />
    </>
  );
}

export function supportPage(language: Language): PageOptions {
  const t = TEXTS[language];
  return {
    language,
    title: `${t.supportTitle} · ${SITE_NAME}`,
    description: t.supportDescription,
    bodyClass: "doc",
    kept: true,
    body: <Body language={language} />,
    markdownMeta: { title: `${TEXTS.en.supportTitle} · ${SITE_NAME}`, description: TEXTS.en.supportDescription },
    markdown: () => docMarkdown(markupOf(<Body language="en" />)),
  };
}
