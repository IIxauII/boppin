// Whether a request gets a Saved app redirect or the page is decided in saved-app.ts.

import { isPreviewBot } from "./lib/bots";
import { visitorCountry } from "./visitor-country";
import { shareDecision } from "./saved-app";
import { liveLinks, SHARE_ID_PATTERN, type Bop, type LinksAnswer } from "@boppin/bop";
import type { FindBop } from "./types";
import { messagePage, pageResponse, type PageOptions } from "./ui/layout";
import { sharePageOptions } from "./ui/share";

/** A person's opening may start a look; `looking` says whether one runs now. */
export type OpenBop = (id: string, byPerson: boolean) => Promise<{ bop: Bop; looking: boolean } | null>;

/** The bop's object answers a share page's socket (`src/bop-object.ts`). */
export type ConnectBop = (id: string, request: Request) => Promise<Response>;

export async function shareRoute(request: Request, url: URL, id: string, open: OpenBop): Promise<Response> {
  const opened = SHARE_ID_PATTERN.test(id) ? await open(id, !isPreviewBot(request.headers.get("User-Agent"))) : null;
  if (opened === null) return notFound();
  const outcome = shareOutcome(request, url, opened.bop, opened.looking);
  return outcome instanceof Response ? outcome : pageResponse(outcome);
}

/** Pure, so warm-up can run it. */
export function shareOutcome(request: Request, url: URL, bop: Bop, looking: boolean): Response | PageOptions {
  const decision = shareDecision(request, url, bop);
  if (decision instanceof Response) return decision;
  // A Preview bot's country is its data centre's.
  const country = isPreviewBot(request.headers.get("User-Agent")) ? null : visitorCountry(request);
  return sharePageOptions(bop, { origin: url.origin, country, savedApp: decision, looking });
}

/** A share page's socket, open while a look for the bop runs. */
export function liveRoute(request: Request, id: string, connect: ConnectBop): Promise<Response> {
  if (!SHARE_ID_PATTERN.test(id)) return Promise.resolve(new Response("No such bop", { status: 404 }));
  return connect(id, request);
}

/** The bop's real links, for a share page coming back from the background while it listened. */
export async function linksRoute(id: string, find: FindBop): Promise<Response> {
  const bop = SHARE_ID_PATTERN.test(id) ? await find(id) : null;
  if (bop === null) return Response.json({ links: [] } satisfies LinksAnswer, { status: 404, headers: { "Cache-Control": "no-store" } });
  return Response.json({ links: liveLinks(bop.links) } satisfies LinksAnswer, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

function notFound(): Response {
  return messagePage({ title: "This link doesn't exist", text: "It may have been mistyped. You can make a new one in a few seconds." }, 404);
}
