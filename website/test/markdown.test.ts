import { describe, expect, it } from "vitest";
import { landingContext } from "../src/pages/landing";
import { SOURCE_MUSIC_APPS } from "./source-music-apps";
import { docMarkdown, mdLink, mdText } from "../src/components/markdown";
import { landingMarkdown } from "../src/pages/markdown-pages";

describe("mdText", () => {
  it("keeps a music app's text text: no markup, no line break", () => {
    expect(mdText("*NSYNC [Live] <3 _x_ `y` a|b \\")).toBe("\\*NSYNC \\[Live\\] \\<3 \\_x\\_ \\`y\\` a\\|b \\\\");
    expect(mdText("  Title\n\n# Not a heading  ")).toBe("Title # Not a heading");
    expect(mdText("R&B ~~x~~")).toBe("R\\&B \\~\\~x\\~\\~");
  });

  it("keeps text that starts a line from making it a heading or a list", () => {
    expect(mdText("- Intro")).toBe("\\- Intro");
    expect(mdText("+ more")).toBe("\\+ more");
    expect(mdText("# Hashtag")).toBe("\\# Hashtag");
    expect(mdText("=")).toBe("\\=");
    expect(mdText("1999. Remix")).toBe("1999\\. Remix");
    expect(mdText("2) Two")).toBe("2\\) Two");
    expect(mdText("1999 Remix")).toBe("1999 Remix");
  });
});

describe("mdLink", () => {
  it("keeps the destination one token", () => {
    expect(mdLink("Song (Live)", "https://example.com/a b(c)<d>")).toBe(
      "[Song (Live)](https://example.com/a%20b%28c%29%3Cd%3E)",
    );
  });
});

describe("docMarkdown", () => {
  it("writes headings, paragraphs, one list's items line by line, links and code", () => {
    const markup =
      '<main><a class="wordmark" href="/"><svg></svg></a><h1>Title</h1><p class="updated">Last &amp; first</p>' +
      '<h2 id="a">Part</h2><p>See the <a href="https://x.test/p">policy</a>, named <code>saved-music-app</code>.</p>' +
      '<ul>\n<li>One</li>\n<li>Two</li></ul><h3>Sub</h3><p>End.</p></main><footer><a href="/">Home</a></footer>';
    expect(docMarkdown(markup)).toBe(
      "# Title\n\nLast & first\n\n## Part\n\nSee the [policy](https://x.test/p), named `saved-music-app`.\n\n- One\n- Two\n\n### Sub\n\nEnd.",
    );
  });
});

describe("landingMarkdown", () => {
  it("offers a song link to post, and says a song's name needs the landing page's script", () => {
    const url = new URL("https://boppin.test/");
    const pasted = "never gonna";
    const error = "Song search needs JavaScript. Paste a Spotify song link.";
    const markdown = landingMarkdown(
      landingContext(new Request(url), url, SOURCE_MUSIC_APPS, {
        shows: "paste-failed",
        pasted,
        error,
        englishError: error,
      }),
      error,
    );
    expect(markdown).toContain(error);
    expect(markdown).toContain(
      "Post the form field `url` (`application/x-www-form-urlencoded`) to https://boppin.test/api/v1/paste: a song link from",
    );
    expect(markdown).toContain("- A song's name is refused: finding a song by name takes the landing page's script.");
    expect(markdown).not.toContain("list of songs");
  });
});
