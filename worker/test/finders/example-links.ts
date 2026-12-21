import type { MusicAppId, MusicAppInfo } from "@boppin/catalog";

export function exampleLinks(musicApp: MusicAppInfo): Array<{ readonly musicApp: MusicAppId; readonly url: string }> {
  return (musicApp.linkHosts ?? []).map((host) => ({
    musicApp: musicApp.id,
    url: `https://${host.replace(/^\*\./u, "artist.")}/track/1`,
  }));
}
