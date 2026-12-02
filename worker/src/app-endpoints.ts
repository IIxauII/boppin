// The endpoints the boppin apps call, each versioned on its own (../docs/adr/0003-each-endpoint-is-versioned-on-its-own.md).
import { CATALOG, inReaderOrder, type Country, type MusicAppId } from "@boppin/catalog";
import { readerCountry } from "@boppin/website";

export interface MusicAppsAnswer {
  /** How many of `musicApps` come before More apps. */
  shown: number;
  musicApps: { id: MusicAppId; name: string }[];
}

/** No Saved music app: it never leaves the device, so the boppin app moves it to the front itself. */
function musicApps(country: Country | null): MusicAppsAnswer {
  const { shown, more } = inReaderOrder(
    CATALOG.map(({ id, name }) => ({ musicApp: id, name })),
    { country, savedMusicApp: null },
  );
  return { shown: shown.length, musicApps: [...shown, ...more].map(({ musicApp, name }) => ({ id: musicApp, name })) };
}

const ENDPOINTS: ReadonlyMap<string, (request: Request) => unknown> = new Map([
  ["/api/v1/music-apps", (request: Request) => musicApps(readerCountry(request))],
]);

export function appEndpoint(request: Request, pathname: string): Response | null {
  const answer = ENDPOINTS.get(pathname);
  if (answer === undefined) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }
  // The answer can depend on the request's country, which no shared cache keys on.
  return Response.json(answer(request), { headers: { "Cache-Control": "private, no-store" } });
}
