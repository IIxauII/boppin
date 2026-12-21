import { TEXTS, type Language } from "@boppin/texts/website";
import type { JSX } from "hono/jsx/jsx-runtime";
import { type PageOptions, SITE_NAME } from "../components/layout";
import { docMarkdown } from "../components/markdown";
import { markupOf } from "../components/markup";
import { Foot, Wordmark } from "../components/page-parts";

export type SectionProps = { readonly t: (typeof TEXTS)[Language]; readonly language: Language };

export function documentPage(
  name: "privacy" | "support",
  language: Language,
  Sections: (props: SectionProps) => JSX.Element,
): PageOptions {
  const title = `${name}Title` as const;
  const description = `${name}Description` as const;
  const bodyIn = (shown: Language) => (
    <>
      <main class="doc-wrap">
        <Wordmark language={shown} />
        <h1>{TEXTS[shown][title]}</h1>
        <Sections t={TEXTS[shown]} language={shown} />
      </main>
      <Foot language={shown} />
    </>
  );
  return {
    language,
    title: `${TEXTS[language][title]} · ${SITE_NAME}`,
    description: TEXTS[language][description],
    bodyClass: "doc",
    kept: true,
    body: bodyIn(language),
    markdownMeta: { title: `${TEXTS.en[title]} · ${SITE_NAME}`, description: TEXTS.en[description] },
    markdown: () => docMarkdown(markupOf(bodyIn("en"))),
  };
}
