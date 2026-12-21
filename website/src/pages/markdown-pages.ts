import { inReaderOrder, musicAppName } from "@boppin/catalog";
import { bopPagePath, isRealMatch, LOOK_LOCK_MS, type Bop } from "@boppin/bop";
import type { LandingContext } from "./landing";
import { TEXTS } from "@boppin/texts/website";
import { SITE_NAME } from "../components/layout";
import { mdLink, mdText } from "../components/markdown";
import { sourceMusicAppNames } from "@boppin/paste";
import type { BopPageContext } from "./bop-page";
import { BOPS_ENDPOINT, SUGGESTIONS_ENDPOINT } from "../rules/endpoints";

function makeALink(context: LandingContext): string {
  const { origin } = context;
  return `## Make a link

Both addresses take JSON (\`Content-Type: application/json\`) and answer JSON.

- To find songs by name: \`POST ${origin}${SUGGESTIONS_ENDPOINT}\` with \`{"text": "<song name>"}\`. Each song in the answer has a \`link\`.
- To make the bop: \`POST ${origin}${BOPS_ENDPOINT}\` with \`{"text": "<song link>"}\`, a found song's \`link\` or a song link from ${mdText(sourceMusicAppNames(context.sourceMusicApps))}. The answer's \`bop.shortLink\` is the link to share.

${mdLink(TEXTS.en.privacyTitle, `${origin}/privacy`)}`;
}

export function landingMarkdown(context: LandingContext): string {
  return [`# ${SITE_NAME}`, TEXTS.en.sitePitch, makeALink(context)].join("\n\n");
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
  const links = [...shown, ...more].map(
    (link) => `- ${mdLink(musicAppName(link.musicApp), link.url)}${isRealMatch(link.match) ? "" : " (search)"}`,
  );
  const looking = context.looking
    ? `\n\nboppin is still looking for direct links. Ask again in ${Math.ceil(LOOK_LOCK_MS / 1000)} seconds for the ones it finds.`
    : "";
  return `# ${mdText(recording.title)}\n\n${facts.join("\n")}\n\n## Listen on\n\n${links.join("\n")}${looking}`;
}
