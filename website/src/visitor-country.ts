import type { Country } from "@boppin/catalog";

/** Cloudflare's guess from the IP address. `XX` is its "no data" and `T1` is Tor: both count as no country. */
export function visitorCountry(request: Request): Country | null {
  // `cf` is only on a Worker's Request, so the website, typed without the Workers runtime, names it here.
  const country: unknown = (request as { cf?: { country?: unknown } }).cf?.country;
  return typeof country === "string" && /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null;
}
