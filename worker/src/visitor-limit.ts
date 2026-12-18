import { describe, logError } from "./lib/log";

/**
 * Keyed on the IP address, though Cloudflare advises against it: a song search has no account or key to count by, and
 * people sharing an address are only slowed for a minute.
 */
export async function visitorAllowed(binding: RateLimit, request: Request): Promise<boolean> {
  const ip = request.headers.get("CF-Connecting-IP");
  // Cloudflare sets the header on every request it serves, so one without it came from local tools.
  if (ip === null) return true;
  try {
    return (await binding.limit({ key: ip })).success;
  } catch (error) {
    // The limit is a brake, not a gate, so a failing binding lets every call through.
    logError({ event: "visitor_limit_failed", error: describe(error) });
    return true;
  }
}
