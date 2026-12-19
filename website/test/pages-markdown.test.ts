import { describe, expect, it } from "vitest";
import type { Bop } from "@boppin/bop";
import { landingRoute, pasteFailedPage } from "../src/landing-route";
import { bopPage, bopPageResponse, DEEZER_TRACK, FULL_BOP, RECORDING } from "./bops";
import { musicAppButtons } from "./page";
import { askedInMarkdown, ORIGIN, requestTo } from "./requests";
import { SOURCE_MUSIC_APPS } from "./source-music-apps";

const SWITCHED_ON = SOURCE_MUSIC_APPS.filter(({ id }) => id !== "tidal" && id !== "youtube");
const GERMAN = { "Accept-Language": "de" };
const REFUSED = { de: "boppin kennt diese Website nicht.", en: "boppin doesn't know that site." };

describe("the landing page in markdown", () => {
  const request = requestTo(`${ORIGIN}/`, { headers: GERMAN });
  const markdown = () => askedInMarkdown(landingRoute(request, new URL(request.url), SWITCHED_ON), GERMAN);

  it("gives frontmatter from its meta tags, then how to make a link, in English for a German reader too", async () => {
    const text = await markdown();
    expect(text).toContain(
      `---\ntitle: "boppin"\ndescription: "Paste a song link from Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp, or search for a song, and get one short link that opens in every music app."\nimage: "${ORIGIN}/og.png"\n---\n\n# boppin\n\nPaste a song link or search for a song, get one short link that opens in every music app.`,
    );
    expect(text).toContain(
      `## Make a link\n\nPost the form field \`url\` (\`application/x-www-form-urlencoded\`) to ${ORIGIN}/api/v1/paste`,
    );
    expect(text).toContain("a song link from Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp.");
    expect(text).toContain(`[Privacy policy and terms](${ORIGIN}/privacy)`);
    expect(text).not.toMatch(/<[a-z]/u);
  });

  it("says why a paste was refused in English, and none of the paste", async () => {
    const page = pasteFailedPage(request, new URL(request.url), {
      pasted: "https://example.com/<b>x</b>",
      message: (language) => REFUSED[language],
      status: 422,
      sourceMusicApps: SWITCHED_ON,
    });
    const text = await askedInMarkdown(page, GERMAN);
    expect(text).toContain("boppin doesn't know that site.");
    expect(text).not.toContain("kennt diese Website");
    expect(text).not.toContain("example.com");
  });
});

const markdownOf = (bop: Bop, options: Parameters<typeof bopPage>[2] = {}) =>
  askedInMarkdown(bopPageResponse(bop, "", options));

describe("a bop page in markdown", () => {
  it("gives the song, its short link and every music app's link, search links marked", async () => {
    const text = await markdownOf(FULL_BOP);
    expect(text).toContain('title: "Never Gonna Give You Up – Rick Astley · boppin"');
    expect(text).toContain('image: "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673"');
    expect(text).toContain("# Never Gonna Give You Up\n\n- Artist: Rick Astley\n");
    expect(text).toContain(`- Short link: ${ORIGIN}/s/${RECORDING.id}\n\n## Listen on\n\n`);
    const listed = [...text.matchAll(/^- \[([^\]]+)\]\(([^)]+)\)( \(search\))?$/gmu)].map((match) => ({
      href: match[2],
      search: match[3] !== undefined,
    }));
    expect(listed).toEqual(musicAppButtons(await bopPage(FULL_BOP)).map(({ href, search }) => ({ href, search })));
    expect(text).toContain(`- [Deezer](${DEEZER_TRACK})\n`);
  });

  it("says a look is still running, while it runs", async () => {
    const LOOKING = "boppin is still looking for direct links. Ask again in 35 seconds for the ones it finds.";
    expect(await markdownOf(FULL_BOP, { looking: true })).toContain(LOOKING);
    expect(await markdownOf(FULL_BOP)).not.toContain(LOOKING);
  });

  it("stays English for a German reader", async () => {
    const text = await markdownOf(FULL_BOP, { headers: GERMAN });
    expect(text).toBe(await markdownOf(FULL_BOP));
    expect(text).toContain('\ndescription: "Listen on the music app you use."\n');
    expect(text).toContain("[YouTube Music](https://music.youtube.com/search?q=");
  });
});
