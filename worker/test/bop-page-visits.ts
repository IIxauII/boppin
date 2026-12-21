import { bopPageRoute } from "../src/web/pages/bop-page";
import { readerOf } from "../src/web/request";
import type { Bop } from "@boppin/bop";
import { SPOTIFY_LINK } from "./song-links";

const ORIGIN = "https://boppin.test";

export const ID = "Ab3dE9xZ";

const BOP: Bop = {
  recording: {
    id: ID,
    isrc: null,
    title: "Never Gonna Give You Up",
    artist: "Rick Astley",
    album: null,
    durationMs: null,
    artworkUrl: null,
    createdAt: 1,
    checkedAt: 1,
  },
  links: [
    { musicApp: "spotify", trackId: "4uLU6hMCjMI75M1A2tKUQC", url: SPOTIFY_LINK, match: "source" },
    { musicApp: "tidal", trackId: null, url: "https://tidal.com/search?q=never", match: "search" },
  ],
};

export function store(looking = false, bop: Bop = BOP) {
  return { open: (id: string) => Promise.resolve(id === ID ? { bop, looking } : null) };
}

export type Visit = RequestInit & { readonly query?: string; readonly country?: string | null | undefined };

export async function visit(id: string, open: ReturnType<typeof store>["open"], init?: Visit): Promise<Response> {
  const request = new Request(`${ORIGIN}/s/${id}${init?.query ?? ""}`, { ...init, cf: { country: init?.country } });
  const opened = await open(id);
  if (opened === null) throw new Error(`no bop ${id}`);
  return bopPageRoute(readerOf(request), new URL(request.url), opened);
}
