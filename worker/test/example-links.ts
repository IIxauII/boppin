import type { MusicAppInfo } from "@boppin/catalog";
import type { LiveLink } from "@boppin/bop";

/** One per link host, as a finder would hand them over. */
export function exampleLinks(musicApp: MusicAppInfo): LiveLink[] {
  return (musicApp.linkHosts ?? []).map((host) => ({
    musicApp: musicApp.id,
    url: `https://${host.replace(/^\*\./u, "artist.")}/track/1`,
  }));
}
