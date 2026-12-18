import type { Country } from "@boppin/catalog";

/** Cloudflare's guess from the IP address. `XX` is its "no data" and `T1` is Tor: both count as no country. */
export function readerCountry(request: Request): Country | null {
  // `cf` is only on a Worker's Request, so the website, typed without the Workers runtime, names it here.
  const cf: unknown = "cf" in request ? request.cf : null;
  const country: unknown = typeof cf === "object" && cf !== null && "country" in cf ? cf.country : null;
  return typeof country === "string" && /^[A-Z]{2}$/u.test(country) && country !== "XX" ? country : null;
}
