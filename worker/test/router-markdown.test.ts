import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import { madeId, matched } from "./helpers";
import { SPOTIFY_LINK, DEEZER_LINK } from "./song-links";
import { ORIGIN, setup, paste, buttons, markdownOf } from "./router-requests";

beforeEach(resetBops);

const MARKDOWN = { Accept: "text/markdown" };

describe("markdown for agents", () => {
  const BROWSER = { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" };

  it("answers the landing page in markdown: frontmatter from its meta tags, then how to make a link", async () => {
    const { request } = setup();
    const response = await request("/", { headers: MARKDOWN });
    expect(response.status).toBe(200);
    const text = await markdownOf(response);
    expect(text.startsWith(`---\ntitle: "boppin"\ndescription: "Paste a song link from `)).toBe(true);
    expect(text).toContain(`\nimage: "${ORIGIN}/og.png"\n---\n\n# boppin\n\n`);
    expect(text).toContain(
      `## Make a link\n\nPost the form field \`url\` (\`application/x-www-form-urlencoded\`) to ${ORIGIN}/api/v1/paste`,
    );
    expect(text).toContain(`[Privacy policy and terms](${ORIGIN}/privacy)`);
    expect(text).not.toMatch(/<[a-z]/u);
  });

  it("keeps HTML for a browser and a request without Accept, and says the answer depends on Accept and the language", async () => {
    const { request } = setup();
    for (const init of [{ headers: BROWSER }, {}]) {
      const response = await request("/", init);
      expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
      expect(response.headers.get("Vary")).toBe("Accept, Accept-Language");
      expect(response.headers.get("Content-Signal")).toBeNull();
      expect(await response.text()).toContain("<!doctype html>");
    }
  });

  it("lets search engines index the markdown of the pages they may index as HTML", async () => {
    const { request } = setup();
    for (const path of ["/", "/privacy"])
      expect((await request(path, { headers: MARKDOWN })).headers.get("X-Robots-Tag")).toBeNull();
  });

  it("leaves answers that are not pages as they are", async () => {
    const { request } = setup();
    expect((await request("/robots.txt", { headers: MARKDOWN })).headers.get("Content-Type")).toBe(
      "text/plain; charset=utf-8",
    );
    expect((await request("/sitemap.xml", { headers: MARKDOWN })).headers.get("Content-Type")).toBe(
      "application/xml; charset=utf-8",
    );
    expect((await request("/s/AAAAAAAA/links", { headers: MARKDOWN })).headers.get("Content-Type")).toBe(
      "application/json",
    );
  });
});

describe("a bop page in markdown", () => {
  it("answers a bop page with the song, its short link and every music app's link, search links marked", async () => {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    const response = await request(`/s/${id}`, { headers: MARKDOWN });
    expect(response.status).toBe(200);
    const text = await markdownOf(response);
    const html = await (await request(`/s/${id}`)).text();
    expect(text).toContain('title: "Never Gonna Give You Up – Rick Astley · boppin"');
    expect(text).toContain('image: "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673"');
    expect(text).toContain(`# Never Gonna Give You Up\n\n- Artist: Rick Astley\n`);
    expect(text).toContain(`- Short link: ${ORIGIN}/s/${id}\n\n## Listen on\n\n`);
    const listed = [...text.matchAll(/^- \[([^\]]+)\]\(([^)]+)\)( \(search\))?$/gmu)].map((match) => ({
      href: match[2],
      search: match[3] !== undefined,
    }));
    expect(listed).toEqual(
      buttons(html).map((button) => ({ href: button.href.replaceAll("&amp;", "&"), search: button.search })),
    );
    expect(text).toContain(`- [Deezer](${DEEZER_LINK})\n`);
    // The HTML page's meta robots, which markdown has no place for.
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it("says a look is still running, while it runs", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    const text = await markdownOf(await request(`/s/${id}`, { headers: MARKDOWN }));
    expect(text).toContain("boppin is still looking for direct links. Ask again in 35 seconds for the ones it finds.");
  });

  it("answers a form post the way the paste box does, and the bop page it leads to with the short link", async () => {
    const { request } = setup();
    const posted = await request("/api/paste", {
      method: "POST",
      headers: { ...MARKDOWN, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url: SPOTIFY_LINK }).toString(),
    });
    expect(posted.status).toBe(303);
    const location = posted.headers.get("Location")!;
    const id = madeId(posted);
    const text = await markdownOf(await request(location, { headers: MARKDOWN }));
    expect(text).toContain(`# Never Gonna Give You Up\n\n- Artist: Rick Astley\n`);
    expect(text).toContain(`- Short link: ${ORIGIN}/s/${id}\n`);
  });
});

describe("a Refusal or a missing page in markdown", () => {
  it("answers a refused paste with its message and status, and none of the paste", async () => {
    const { request } = setup();
    const response = await request("/api/paste", {
      method: "POST",
      headers: { ...MARKDOWN, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url: "https://example.com/<b>x</b>" }).toString(),
    });
    expect(response.status).toBe(422);
    const text = await markdownOf(response);
    expect(text).toContain("boppin doesn't know that site.");
    expect(text).not.toContain("example.com");
  });

  it("writes a refused paste's message in English when German is asked for", async () => {
    const { request } = setup();
    const response = await request("/api/paste", {
      method: "POST",
      headers: { ...MARKDOWN, "Accept-Language": "de", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url: "https://example.com/x" }).toString(),
    });
    expect(response.status).toBe(422);
    const text = await markdownOf(response);
    expect(text).toContain("boppin doesn't know that site. Paste a Spotify,");
    expect(text).not.toContain("kennt diese Website");
  });

  it("answers a missing page and a missing bop in markdown, with their 404", async () => {
    const { request } = setup();
    for (const [path, heading] of [
      ["/nothing-here", "# 404"],
      ["/s/AAAAAAAA", "# This link doesn't exist"],
    ] as const) {
      const response = await request(path, { headers: MARKDOWN });
      expect(response.status).toBe(404);
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
      const text = await markdownOf(response);
      expect(text).toContain(`${heading}\n\n`);
      expect(text).toContain(`[Convert a song link](${ORIGIN}/)`);
    }
  });
});

describe("Privacy policy and terms in markdown", () => {
  it("answers Privacy policy and terms with every heading and link the page has", async () => {
    const { request } = setup();
    const html = await (await request("/privacy")).text();
    const text = await markdownOf(await request("/privacy", { headers: MARKDOWN }));
    expect(text).toContain('title: "Privacy policy and terms · boppin"');
    expect(text).toContain("# Privacy policy and terms\n\nLast updated ");
    const headings = [...html.matchAll(/<h([23]) id="[^"]+">([^<]+)<\/h\1>/gu)];
    expect(headings.length).toBeGreaterThan(5);
    for (const [, level, heading] of headings) expect(text).toContain(`\n${"#".repeat(Number(level))} ${heading}\n`);
    expect(text).toContain("[YouTube Terms of Service](https://www.youtube.com/t/terms)");
    expect(text).toContain("[Google Privacy Policy](https://www.google.com/policies/privacy)");
    expect(text).toContain("named `saved-music-app`");
    expect(text).toContain("[boppin@boppin.de](mailto:boppin@boppin.de)");
  });

  it("builds Privacy policy and terms only of the elements its markdown is read from", async () => {
    const { request } = setup();
    const html = await (await request("/privacy")).text();
    const main = matched(/<main class="doc-wrap">[\s\S]*<\/main>/u, html);
    // The wordmark's link and logo carry no text; every other element is one docMarkdown knows.
    const tags = new Set([...main.matchAll(/<([a-z][a-z0-9]*)\b/gu)].map((match) => match[1]!));
    expect(
      [...tags].filter((tag) => !["main", "a", "svg", "path", "h1", "h2", "h3", "p", "ul", "li", "code"].includes(tag)),
    ).toEqual([]);
    expect(main).not.toMatch(/&(?!amp;|lt;|gt;|quot;|#39;)[a-z#0-9]+;/u);
  });
});
