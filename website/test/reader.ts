import { expect } from "vitest";
import type { Bop } from "@boppin/bop";
import { DEEZERS_REAL_LINK, RECORDING } from "./bops";

// A browser asking boppin.de, with the Saved music app its cookie holds, and what comes of it.

const ORIGIN = "https://boppin.test";
export const ID = RECORDING.id;
const PERSON =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const BOT = "WhatsApp/2.23.20.0 A";
export const SAVE_COOKIE = (musicApp: string) =>
  `saved-music-app=${musicApp}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax`;
export const CLEARED_COOKIE = "saved-music-app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax";

/** Deezer has a real track link, Tidal only a search link, and Apple Music no link at all. */
export const BOP: Bop = {
  recording: RECORDING,
  links: [
    {
      musicApp: "spotify",
      trackId: "4uLU6hMCjMI75M1A2tKUQC",
      url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
      match: "source",
    },
    DEEZERS_REAL_LINK,
    {
      musicApp: "tidal",
      trackId: null,
      url: "https://tidal.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
      match: "search",
    },
  ],
};

export type Who = "person" | "bot";

export function request(path: string, cookie: string | null, who: Who): { request: Request; url: URL } {
  const headers: Record<string, string> = { "User-Agent": who === "bot" ? BOT : PERSON };
  if (cookie !== null) headers.Cookie = cookie;
  const asked = new Request(`${ORIGIN}${path}`, { headers });
  return { request: asked, url: new URL(asked.url) };
}

/** Flattened so a table row can state it. */
export type Outcome =
  | { readonly redirect: string; readonly setCookie: string | null }
  | { readonly show: { readonly savedMusicApp: string | null; readonly notice: string | null } };

function noticeLabel(notice: { readonly kind: string; readonly musicApp: string } | null): string | null {
  return notice === null ? null : `${notice.kind} ${notice.musicApp}`;
}

export function outcome(
  decision:
    | Response
    | {
        readonly savedMusicApp: string | null;
        readonly notice: { readonly kind: string; readonly musicApp: string } | null;
      },
): Outcome {
  if (decision instanceof Response) {
    expect(decision.status).toBe(302);
    expect(decision.headers.get("Cache-Control")).toBe("private, no-store");
    return { redirect: decision.headers.get("Location") ?? "", setCookie: decision.headers.get("Set-Cookie") };
  }
  return { show: { savedMusicApp: decision.savedMusicApp, notice: noticeLabel(decision.notice) } };
}

/** A table row: what it says, the cookie, who asks, the query, and what comes of it. */
export type Row = readonly [says: string, cookie: string | null, who: Who, query: string, then: Outcome];

export const show = (savedMusicApp: string | null, notice: string | null = null): Outcome => ({
  show: { savedMusicApp, notice },
});
export const go = (redirect: string, setCookie: string | null = null): Outcome => ({ redirect, setCookie });
