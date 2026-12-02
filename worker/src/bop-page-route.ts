import { isPreviewBot, messagePage, pageResponse, bopPageOutcome, readerLanguage, type Message } from "@boppin/website";
import { TEXTS } from "@boppin/texts/worker";
import { liveLinks, SHARE_ID_PATTERN, type Bop, type LinksAnswer } from "@boppin/bop";
import type { FindBop } from "./types";

/** A person's opening may start a look; `looking` says whether one runs now. */
export type OpenBop = (id: string, byPerson: boolean) => Promise<{ bop: Bop; looking: boolean } | null>;

/** The bop's object answers a bop page's socket (`src/bop-object.ts`). */
export type ConnectBop = (id: string, request: Request) => Promise<Response>;

export async function bopPageRoute(request: Request, url: URL, id: string, open: OpenBop): Promise<Response> {
  const opened = SHARE_ID_PATTERN.test(id) ? await open(id, !isPreviewBot(request.headers.get("User-Agent"))) : null;
  if (opened === null) return messagePage(readerLanguage(request.headers.get("Accept-Language")), BOP_MISSING, 404);
  const outcome = bopPageOutcome(request, url, opened.bop, opened.looking);
  return outcome instanceof Response ? outcome : pageResponse(outcome);
}

/** A bop page's socket, open while a look for the bop runs. */
export function liveRoute(request: Request, id: string, connect: ConnectBop): Promise<Response> {
  if (!SHARE_ID_PATTERN.test(id)) return Promise.resolve(new Response("No such bop", { status: 404 }));
  return connect(id, request);
}

/** The bop's real links, for a bop page coming back from the background while it listened. */
export async function linksRoute(id: string, find: FindBop): Promise<Response> {
  const bop = SHARE_ID_PATTERN.test(id) ? await find(id) : null;
  if (bop === null) return Response.json({ links: [] } satisfies LinksAnswer, { status: 404, headers: { "Cache-Control": "no-store" } });
  return Response.json({ links: liveLinks(bop.links) } satisfies LinksAnswer, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

const BOP_MISSING: Message = (language) => ({ title: TEXTS[language].bopMissingTitle, text: TEXTS[language].bopMissingText });
