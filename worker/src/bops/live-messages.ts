import { BOPPIN_APP_LIVE_MESSAGE, type BoppinAppLiveMessage, type LiveMessage } from "@boppin/bop";
import { answerText } from "../lib/answers";

export type LiveListener = "website" | "boppinApp";

export const LIVE_ENDPOINT = "/api/v1/bops/<id>/live";

export const LIVE_LISTENER_HEADER = "X-Boppin-Live-Listener";

const BOPPIN_APP: LiveListener = "boppinApp";

export function listenerOf(request: Request): LiveListener {
  return request.headers.get(LIVE_LISTENER_HEADER) === BOPPIN_APP ? BOPPIN_APP : "website";
}

export function socketTags(listener: LiveListener): string[] {
  return listener === BOPPIN_APP ? [BOPPIN_APP] : [];
}

export function listenerTagged(tags: readonly string[]): LiveListener {
  return tags.includes(BOPPIN_APP) ? BOPPIN_APP : "website";
}

export function liveMessageText(message: LiveMessage, listener: LiveListener): string {
  return listener === "website"
    ? JSON.stringify(message)
    : answerText(LIVE_ENDPOINT, BOPPIN_APP_LIVE_MESSAGE, forBoppinApp(message));
}

function forBoppinApp(message: LiveMessage): BoppinAppLiveMessage {
  if (message.type === "done") return message;
  return { type: message.type, links: message.links.map(({ musicApp, url }) => ({ id: musicApp, url })) };
}
