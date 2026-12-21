import { refusalSentence, type RefusalTexts, type SentRefusal } from "../rules/refusal-sentence";
import { pageSays } from "./page-says";

// oxlint-disable-next-line typescript/no-unsafe-assignment -- The server writes it as `RefusalTexts` (src/components/refusal-texts.ts).
const texts: RefusalTexts = JSON.parse(pageSays("refusals"));

export function refusalSays(refusal: Pick<SentRefusal, "code" | "values" | "pasteInstead">): string {
  return refusalSentence(texts, refusal);
}
