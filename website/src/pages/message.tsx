import { TEXTS, type Language } from "@boppin/texts/website";
import { type PageOptions, SITE_NAME } from "../components/layout";
import { mdLink, mdText } from "../components/markdown";
import { DECK, PrivacyLink, Wordmark } from "../components/page-parts";

const MESSAGES = {
  pageMissing: { status: 404, title: "pageMissingTitle", text: "pageMissingText" },
  bopMissing: { status: 404, title: "bopMissingTitle", text: "bopMissingText" },
  failed: { status: 500, title: "failedTitle", text: "failedText" },
} as const;

export function messagePage(language: Language, name: keyof typeof MESSAGES): PageOptions {
  const { status, title, text } = MESSAGES[name];
  const t = TEXTS[language];
  return {
    status,
    language,
    title: `${t[title]} · ${SITE_NAME}`,
    description: t.sitePitch,
    bodyClass: "plain",
    noindex: true,
    markdownMeta: { title: `${TEXTS.en[title]} · ${SITE_NAME}`, description: TEXTS.en.sitePitch },
    markdown: (origin) =>
      `# ${mdText(TEXTS.en[title])}\n\n${mdText(TEXTS.en[text])}\n\n${mdLink(TEXTS.en.convertSongLink, `${origin}/`)}`,
    body: (
      <>
        <main class="message">
          <Wordmark language={language} />
          <h1>{t[title]}</h1>
          <p>{t[text]}</p>
          <a class="btn primary" href="/">
            {t.convertSongLink}
          </a>
        </main>
        <footer class="foot">
          <PrivacyLink language={language} />
        </footer>
        {DECK}
      </>
    ),
  };
}
