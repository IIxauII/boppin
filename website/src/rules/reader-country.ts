import type { Country } from "@boppin/catalog";

/** Cloudflare sends `XX` for no data and `T1` for Tor. */
export function readerCountry(country: unknown): Country | null {
  return typeof country === "string" && /^[A-Z]{2}$/u.test(country) && country !== "XX" ? country : null;
}
