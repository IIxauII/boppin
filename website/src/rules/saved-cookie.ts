import { isMusicAppId, type MusicAppId } from "@boppin/catalog";
import { ASKED } from "./endpoints";

/** `ASKED` is kept in it too, as the privacy page promises that boppin sets no other cookie. */
const COOKIE = "saved-music-app";
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

export interface SavedMusicApp {
  readonly savedMusicApp: MusicAppId | null;
  readonly asked: boolean;
}

export function readSaved(cookies: string | null): SavedMusicApp {
  const value = cookieValue(cookies);
  const savedMusicApp = value !== null && isMusicAppId(value) ? value : null;
  return { savedMusicApp, asked: savedMusicApp !== null || value === ASKED };
}

function cookieValue(cookies: string | null): string | null {
  if (cookies === null) return null;
  for (const part of cookies.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== COOKIE) continue;
    return part.slice(eq + 1).trim();
  }
  return null;
}

export function savedCookie(value: MusicAppId | typeof ASKED): string {
  return `${COOKIE}=${value}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; Secure; HttpOnly; SameSite=Lax`;
}

/** Removes `asked` too, as the privacy page promises, so the bop page may ask its question once more. */
export function clearedCookie(): string {
  return `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`;
}
