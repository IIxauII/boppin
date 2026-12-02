// The endpoints the boppin apps call. Each is versioned on its own (docs/adr/0003): a new field is
// added to the version there is; removing one or changing what it means adds a version beside it.
import { CATALOG, inReaderOrder, type Country, type MusicAppId } from "@boppin/catalog";
import { readerCountry } from "@boppin/website";

export interface MusicAppsAnswer {
  /** How many of `musicApps` come before More apps. */
  shown: number;
  musicApps: { id: MusicAppId; name: string }[];
}

/** Ordered as a bop page orders them for the same country. The app moves its Saved music app to the front itself: it never reaches the Worker. */
function musicApps(country: Country | null): MusicAppsAnswer {
  const { shown, more } = inReaderOrder(
    CATALOG.map(({ id, name }) => ({ musicApp: id, name })),
    { country, savedMusicApp: null },
  );
  return { shown: shown.length, musicApps: [...shown, ...more].map(({ musicApp, name }) => ({ id: musicApp, name })) };
}

interface Endpoint {
  method: "GET" | "POST";
  answer(request: Request): Promise<unknown> | unknown;
}

/** By path, `/api/v<N>/<endpoint>`: N counts that endpoint's versions, not the API's. */
const ENDPOINTS: ReadonlyMap<string, Endpoint> = new Map([
  ["/api/v1/music-apps", { method: "GET", answer: (request: Request) => musicApps(readerCountry(request)) }],
]);

/** Null for a path that is no app endpoint. */
export async function appEndpoint(request: Request, pathname: string): Promise<Response | null> {
  const endpoint = ENDPOINTS.get(pathname);
  if (endpoint === undefined) return null;
  const allowed = endpoint.method === "GET" ? ["GET", "HEAD"] : [endpoint.method];
  if (!allowed.includes(request.method)) return new Response("Method not allowed", { status: 405, headers: { Allow: allowed.join(", ") } });
  // The answer can depend on the request's country, which no shared cache keys on.
  return Response.json(await endpoint.answer(request), { headers: { "Cache-Control": "private, no-store" } });
}
