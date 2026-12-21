import { musicAppName } from "@boppin/catalog";
import { TEXTS, type Language } from "@boppin/texts/website";
import type { Child } from "hono/jsx";
import type { Notice } from "../rules/saved-music-app";

function noticeText(notice: Notice, language: Language): Child {
  const texts = TEXTS[language];
  const values = { musicApp: musicAppName(notice.musicApp) };
  switch (notice.kind) {
    case "saved":
      return (
        <>
          {texts.noticeSaved(values)}{" "}
          <a href={notice.undoUrl} rel="nofollow">
            {texts.undo}
          </a>
        </>
      );
    case "opens-here":
      return texts.noticeOpensHere(values);
    case "stopped":
      return texts.noticeStopped(values);
    default:
      return notice satisfies never;
  }
}

export function NoticeLine({ notice, language }: { readonly notice: Notice; readonly language: Language }) {
  return (
    <p class="notice" role="status">
      {noticeText(notice, language)}
    </p>
  );
}
