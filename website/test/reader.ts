import { expect } from "vitest";
import type { Bop } from "@boppin/bop";
import { DEEZERS_REAL_LINK, RECORDING } from "./bops";
import type { Reader } from "../src/rules/reader";
import type { WithoutPage } from "../src/rules/redirect";
import { ORIGIN, PREVIEW_BOT, readerOf } from "./requests";

export const ID = RECORDING.id;
const PERSON =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
export const SAVE_COOKIE = (musicApp: string) =>
  `saved-music-app=${musicApp}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax`;
export const CLEARED_COOKIE = "saved-music-app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax";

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

export function visit(path: string, cookie: string | null, who: Who): { reader: Reader; url: URL } {
  const headers: Record<string, string> = { "User-Agent": who === "bot" ? PREVIEW_BOT : PERSON };
  if (cookie !== null) headers.Cookie = cookie;
  return { reader: readerOf({ headers }), url: new URL(path, ORIGIN) };
}

export type Outcome =
  | { readonly redirect: string; readonly setCookie: string | null }
  | { readonly show: { readonly savedMusicApp: string | null; readonly notice: string | null } };

function noticeLabel(notice: { readonly kind: string; readonly musicApp: string } | null): string | null {
  return notice === null ? null : `${notice.kind} ${notice.musicApp}`;
}

export function outcome(
  decision:
    | Response
    | WithoutPage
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
  if ("redirect" in decision) {
    expect(decision).toMatchObject({ status: 302 });
    expect(decision.publicFor).toBeUndefined();
    return { redirect: decision.redirect, setCookie: decision.cookie ?? null };
  }
  if ("status" in decision) throw new Error("it goes nowhere");
  return { show: { savedMusicApp: decision.savedMusicApp, notice: noticeLabel(decision.notice) } };
}

export type Row = readonly [says: string, cookie: string | null, who: Who, query: string, then: Outcome];

export const show = (savedMusicApp: string | null, notice: string | null = null): Outcome => ({
  show: { savedMusicApp, notice },
});
export const go = (redirect: string, setCookie: string | null = null): Outcome => ({ redirect, setCookie });
