import type { Country } from "@boppin/catalog";

/** Cloudflare sends `XX` for no data and `T1` for Tor. */
export function readerCountry(request: Request): Country | null {
  // The website is typed without the Workers runtime, whose Request alone has `cf`.
  const cf: unknown = "cf" in request ? request.cf : null;
  const country: unknown = typeof cf === "object" && cf !== null && "country" in cf ? cf.country : null;
  return typeof country === "string" && /^[A-Z]{2}$/u.test(country) && country !== "XX" ? country : null;
}
