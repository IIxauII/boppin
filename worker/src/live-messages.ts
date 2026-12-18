import type { MusicAppId } from "@boppin/catalog";
import type { LiveMessage } from "@boppin/bop";

/** boppin.de's bop page, or the boppin app at `GET /api/v1/bops/<id>/live`. */
export type LiveListener = "website" | "boppinApp";

/** Each music app named by `id`, as in a bop answer. */
export type BoppinAppLiveMessage =
  | { readonly type: "snapshot" | "link"; readonly links: readonly { readonly id: MusicAppId; readonly url: string }[] }
  | { readonly type: "done" };

/** Set by the bop store on the request it passes to the bop's object (`src/bop-object.ts`); the website's when absent. */
export const LIVE_LISTENER_HEADER = "X-Boppin-Live-Listener";

/** The socket tag of the boppin app's. The website's socket has none, as those accepted before the tag existed. */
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
