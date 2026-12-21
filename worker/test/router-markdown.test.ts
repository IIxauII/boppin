import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import { SPOTIFY_LINK } from "./song-links";
import { ORIGIN, setup, paste, markdownOf } from "./router-setup";

beforeEach(resetBops);

const MARKDOWN = { Accept: "text/markdown" };

describe("markdown for agents", () => {
  const BROWSER = { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" };

  it.each([
    ["/", "boppin"],
    ["/settings", "Settings · boppin"],
    ["/privacy", "Privacy policy and terms · boppin"],
    ["/support", "Support · boppin"],
  ])("answers %s in markdown", async (path, title) => {
    const { request } = setup();
    const response = await request(path, { headers: MARKDOWN });
    expect(response.status).toBe(200);
    const text = await markdownOf(response);
    expect(text.startsWith(`---\ntitle: "${title}"\n`)).toBe(true);
  });

  it("keeps HTML for a browser and a request without Accept, and says the answer depends on Accept and the language", async () => {
    const { request } = setup();
    for (const init of [{ headers: BROWSER }, {}]) {
      const response = await request("/", init);
      expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
      expect(response.headers.get("Vary")).toBe("Accept, Accept-Language");
      expect(response.headers.get("Content-Signal")).toBeNull();
    }
  });

  it("lets search engines index the markdown of the pages they may index as HTML", async () => {
    const { request } = setup();
    for (const path of ["/", "/privacy"])
      expect((await request(path, { headers: MARKDOWN })).headers.get("X-Robots-Tag")).toBeNull();
  });

  it("leaves answers that are not pages as they are", async () => {
    const { request } = setup();
    expect((await request("/api/v1/bops/AAAAAAAA", { headers: MARKDOWN })).headers.get("Content-Type")).toBe(
      "application/json",
    );
  });
});

describe("a bop page in markdown", () => {
  it("answers a bop page with the song and its short link, kept out of search results", async () => {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    const response = await request(`/s/${id}`, { headers: MARKDOWN });
    expect(response.status).toBe(200);
    const text = await markdownOf(response);
    expect(text).toContain('title: "Never Gonna Give You Up – Rick Astley · boppin"');
    expect(text).toContain(`- Short link: ${ORIGIN}/s/${id}\n`);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it("says a look is still running, while it runs", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    const text = await markdownOf(await request(`/s/${id}`, { headers: MARKDOWN }));
    expect(text).toContain("boppin is still looking for direct links. Ask again in 35 seconds for the ones it finds.");
  });
});

describe("a missing page in markdown", () => {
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
