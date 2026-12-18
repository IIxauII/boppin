// The landing and bop pages in markdown: what the page says, and the form it offers written out
// as the request it posts, so an agent can make a bop the way the paste box does.

import { musicAppName } from "@boppin/catalog";
import { inReaderOrder } from "./music-app-order";
import { bopPagePath, isRealMatch, LOOK_LOCK_MS, type Bop } from "@boppin/bop";
import type { LandingContext } from "./landing";
import { TEXTS } from "@boppin/texts/website";
import { SITE_NAME } from "./layout";
import { mdLink, mdText } from "./markdown";
import { sourceMusicAppNames } from "@boppin/paste";
import type { BopPageContext } from "./bop-page";
import { PASTE_ENDPOINT } from "./endpoints";

function makeALink(context: LandingContext): string {
  const { origin } = context;
  return `## Make a link

Post the form field \`url\` (\`application/x-www-form-urlencoded\`) to ${origin}${PASTE_ENDPOINT}: a song link from ${mdText(sourceMusicAppNames(context.sourceMusicApps))}.

- A song link answers with a redirect to its bop page, which gives its short link.
- A song's name is refused: finding a song by name takes the landing page's script.

${mdLink(TEXTS.en.privacyTitle, `${origin}/privacy`)}`;
}

export function landingMarkdown(context: LandingContext, error: string | null): string {
  const parts = [`# ${SITE_NAME}`, TEXTS.en.sitePitch];
  if (error !== null) parts.push(mdText(error));
  parts.push(makeALink(context));
  return parts.join("\n\n");
}

function duration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function bopPageMarkdown(bop: Bop, context: BopPageContext): string {
  const { recording } = bop;
  const facts = [
    recording.artist.length > 0 ? `Artist: ${mdText(recording.artist)}` : null,
    recording.album === null ? null : `Album: ${mdText(recording.album)}`,
    recording.durationMs === null ? null : `Length: ${duration(recording.durationMs)}`,
    recording.isrc === null ? null : `ISRC: ${mdText(recording.isrc)}`,
    `Short link: ${context.origin}${bopPagePath(recording.id)}`,
  ]
    .filter((fact) => fact !== null)
    .map((fact) => `- ${fact}`);
  const { shown, more } = inReaderOrder(bop.links, {
    country: context.country,
    savedMusicApp: context.savedMusicAppView.savedMusicApp,
  });
  // A search link says so: it opens the music app's search for the song, not the song.
  const links = [...shown, ...more].map(
    (link) => `- ${mdLink(musicAppName(link.musicApp), link.url)}${isRealMatch(link.match) ? "" : " (search)"}`,
  );
  const looking = context.looking
    ? `\n\nboppin is still looking for direct links. Ask again in ${Math.ceil(LOOK_LOCK_MS / 1000)} seconds for the ones it finds.`
    : "";
  return `# ${mdText(recording.title)}\n\n${facts.join("\n")}\n\n## Listen on\n\n${links.join("\n")}${looking}`;
}
