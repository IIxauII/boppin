import type { MusicAppId } from "@boppin/catalog";
import type { LiveMessage } from "@boppin/bop";

export type LiveListener = "website" | "boppinApp";

export type BoppinAppLiveMessage =
  | { readonly type: "snapshot" | "link"; readonly links: readonly { readonly id: MusicAppId; readonly url: string }[] }
  | { readonly type: "done" };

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
  if (listener === "website" || message.type === "done") return JSON.stringify(message);
  const forBoppinApp: BoppinAppLiveMessage = {
    type: message.type,
    links: message.links.map(({ musicApp, url }) => ({ id: musicApp, url })),
  };
  return JSON.stringify(forBoppinApp);
}
