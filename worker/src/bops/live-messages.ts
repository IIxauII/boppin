import { LIVE_MESSAGE, type LiveMessage } from "@boppin/bop";
import { answerText } from "../lib/answers";

/** Under `/api`. */
export const LIVE_ADDRESS = "/v1/bops/:id/live";

export function liveMessageText(message: LiveMessage): string {
  return answerText(`/api${LIVE_ADDRESS.replace(":id", "<id>")}`, LIVE_MESSAGE, message);
}
