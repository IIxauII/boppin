import type { MusicAppInfo } from "@boppin/catalog";
import type { LiveLink } from "@boppin/bop";

export function exampleLinks(musicApp: MusicAppInfo): LiveLink[] {
  return (musicApp.linkHosts ?? []).map((host) => ({
    musicApp: musicApp.id,
    url: `https://${host.replace(/^\*\./u, "artist.")}/track/1`,
  }));
}
