import { LIVE_MESSAGE, type LiveMessage } from "@boppin/bop";
import { answerText } from "../lib/answers";

export const LIVE_ENDPOINT = "/api/v1/bops/<id>/live";

export function liveMessageText(message: LiveMessage): string {
  return answerText(LIVE_ENDPOINT, LIVE_MESSAGE, message);
}
