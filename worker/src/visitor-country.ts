import type { Country } from "@boppin/catalog";

/** Cloudflare's guess from the IP address. `XX` is its "no data" and `T1` is Tor: both count as no country. */
export function visitorCountry(request: Request): Country | null {
  const country: unknown = (request.cf as { country?: unknown } | undefined)?.country;
  return typeof country === "string" && /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null;
}
