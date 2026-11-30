import type { AppInfo } from "../src/apps/catalog";
import type { LiveLink } from "../src/types";

/** One per link host, as a finder would hand them over. */
export function exampleLinks(app: AppInfo): LiveLink[] {
  return (app.linkHosts ?? []).map((host) => ({ provider: app.id, url: `https://${host.replace(/^\*\./, "artist.")}/track/1` }));
}
