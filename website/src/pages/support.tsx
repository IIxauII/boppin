// Apple requires a support address with a way to get in touch, and both stores show this page as theirs.

import type { Language } from "@boppin/texts/website";
import type { PageOptions } from "../components/layout";
import { Email } from "../components/page-parts";
import { withElements } from "../components/with-elements";
import { TRACKER } from "../rules/contact";
import { documentPage, type SectionProps } from "./document";

function Sections({ t }: SectionProps) {
  return (
    <>
      <h2 id="share-sheet">{t.supportShareSheetHeading}</h2>
      <p>{t.supportShareSheetWhat}</p>

      <h2 id="wrong-song">{t.supportWrongSongHeading}</h2>
      <p>{t.supportWrongSongWhat}</p>

      <h2 id="wrong-music-app">{t.supportWrongMusicAppHeading}</h2>
      <p>{t.supportWrongMusicAppWhat}</p>

      <h2 id="contact">{t.supportContactHeading}</h2>
      <p>
        {withElements(t.supportContactWhat, {
          email: <Email />,
          tracker: <a href={TRACKER}>{t.supportTrackerLink}</a>,
        })}
      </p>
    </>
  );
}

export function supportPage(language: Language): PageOptions {
  return documentPage("support", language, Sections);
}
