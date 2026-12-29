import { hasSubdomain } from "@boppin/catalog";
import type { SourceMusicAppLinks } from "../source-music-app-links";

const ARTIST_HOST = /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)\.bandcamp\.com$/u;
const SLUG = /^[A-Za-z0-9_-]+$/u;

export function bandcampArtistHost(host: string): string | null {
  const matched = ARTIST_HOST.exec(host)?.[1];
  return matched !== undefined && matched !== "www" ? matched : null;
}

export const bandcampLinks: SourceMusicAppLinks = {
  read({ host, segments }) {
    if (host !== "bandcamp.com" && !hasSubdomain(host, ".bandcamp.com")) return null;
    const artist = bandcampArtistHost(host) ?? undefined;
    const [type, slug, ...rest] = segments;
    if (artist !== undefined && type === "track" && slug !== undefined && SLUG.test(slug) && rest.length === 0) {
      // Bandcamp makes its slugs in lower case, so a slug typed in another case is the same song.
      return { kind: "track", id: `${artist}/${slug.toLowerCase()}` };
    }
    return artist !== undefined && type === "album" ? { kind: "other-page" } : { kind: "no-song" };
  },
  canonical(id) {
    const [artist, slug] = id.split("/");
    return `https://${artist}.bandcamp.com/track/${slug}`;
  },
};
