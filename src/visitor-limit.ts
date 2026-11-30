// Song searches and suggestions are limited per visitor (#143, #153), so a script typing words can't
// spend the Deezer calls that pastes need.

import { describe, logError } from "./lib/log";

/**
 * Keyed on the IP address, though Cloudflare advises against it: a song search has no account or key
 * to count by, and people sharing an address are only slowed for a minute. Cloudflare sets the
 * header on every request it serves, so one without it came from elsewhere (local tools) and is let
 * through, as is every call while the binding fails: it is a brake, not a gate.
 */
export async function visitorAllowed(binding: RateLimit, request: Request): Promise<boolean> {
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip === null) return true;
  try {
    return (await binding.limit({ key: ip })).success;
  } catch (error) {
    logError({ event: "visitor_limit_failed", error: describe(error) });
    return true;
  }
}
