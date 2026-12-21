import { messagePage, pageResponse, bopPageOutcome, readerLanguage, type Message } from "@boppin/website";
import { TEXTS } from "@boppin/texts/worker";
import type { OpenedBop } from "./looks/paste-and-open";

export function bopPageRoute(request: Request, url: URL, opened: OpenedBop | null): Response {
  if (opened === null) return messagePage(readerLanguage(request.headers.get("Accept-Language")), BOP_MISSING, 404);
  const outcome = bopPageOutcome(request, url, opened.bop, opened.looking);
  return outcome instanceof Response ? outcome : pageResponse(outcome);
}

const BOP_MISSING: Message = (language) => ({
  title: TEXTS[language].bopMissingTitle,
  text: TEXTS[language].bopMissingText,
});
