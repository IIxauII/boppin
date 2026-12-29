import type { Country } from "@boppin/catalog";
import type { Language } from "@boppin/texts/website";
import { readerLanguage } from "./accept";
import { isPreviewBot } from "./bots";
import type { StoreListing } from "./contact";
import { readerCountry } from "./reader-country";
import { readSaved, type SavedMusicApp } from "./saved-cookie";

type Phone = StoreListing["phone"];

export interface Reader extends SavedMusicApp {
  readonly language: Language;
  readonly country: Country | null;
  readonly previewBot: boolean;
  readonly phone: Phone | null;
  readonly crossSite?: boolean;
}

export function readerFrom(header: (name: string) => string | null, country: unknown): Reader {
  const userAgent = header("User-Agent");
  return {
    ...readSaved(header("Cookie")),
    language: readerLanguage(header("Accept-Language")),
    country: readerCountry(country),
    previewBot: isPreviewBot(userAgent),
    phone: readerPhone(userAgent),
    crossSite: header("Sec-Fetch-Site")?.trim().toLowerCase() === "cross-site",
  };
}

/** An iPad whose Safari calls itself a Mac can't be told from a computer, so it sees every store. */
function readerPhone(userAgent: string | null): Phone | null {
  if (userAgent === null) return null;
  if (/iPhone|iPod|iPad/u.test(userAgent)) return "iPhone";
  if (userAgent.includes("Android")) return "Android";
  return null;
}
