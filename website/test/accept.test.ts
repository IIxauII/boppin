import { describe, expect, it } from "vitest";
import { prefersMarkdown, readerLanguage } from "../src/rules/accept";

describe("prefersMarkdown", () => {
  it("takes markdown when the request names it, alone or first", () => {
    expect(prefersMarkdown("text/markdown")).toBe(true);
    expect(prefersMarkdown("text/markdown, text/html;q=0.9, */*;q=0.8")).toBe(true);
    expect(prefersMarkdown("TEXT/Markdown; charset=utf-8")).toBe(true);
  });

  it("takes markdown on a tie with HTML, as Cloudflare's converter does for markdown as one of the options", () => {
    expect(prefersMarkdown("text/html, text/markdown")).toBe(true);
    expect(prefersMarkdown("text/markdown;q=0.5, */*;q=0.5")).toBe(true);
  });

  it("keeps HTML for browsers and for every request that doesn't name markdown", () => {
    expect(prefersMarkdown(null)).toBe(false);
    expect(prefersMarkdown("")).toBe(false);
    expect(prefersMarkdown("*/*")).toBe(false);
    expect(prefersMarkdown("text/*")).toBe(false);
    expect(
      prefersMarkdown("text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8"),
    ).toBe(false);
  });

  it("keeps HTML when the request wants it more, or refuses markdown", () => {
    expect(prefersMarkdown("text/html, text/markdown;q=0.9")).toBe(false);
    expect(prefersMarkdown("text/markdown;q=0")).toBe(false);
    expect(prefersMarkdown("text/markdown;q=0.4, text/*;q=0.5")).toBe(false);
  });

  it("goes by the most specific range for HTML, wherever it stands", () => {
    expect(prefersMarkdown("text/html;q=0.1, text/markdown;q=0.5, */*")).toBe(true);
  });

  it("takes the highest quality among duplicate HTML ranges of equal specificity", () => {
    expect(prefersMarkdown("text/html;level=1;q=0.5, text/html;q=0.9, text/markdown;q=0.8")).toBe(false);
    expect(prefersMarkdown("text/html;q=0.9, text/html;q=0.5, text/markdown;q=0.8")).toBe(false);
    expect(prefersMarkdown("constructor, text/markdown;q=0.5")).toBe(true);
  });

  it("skips an entry whose quality isn't a qvalue", () => {
    expect(prefersMarkdown("text/markdown;q=2")).toBe(false);
    expect(prefersMarkdown("text/markdown;q=abc")).toBe(false);
    expect(prefersMarkdown("text/markdown;q=")).toBe(false);
    expect(prefersMarkdown("text/html;q=5, text/markdown;q=0.3")).toBe(true);
  });
});

describe("readerLanguage", () => {
  it("takes German for a browser that asks for German, in any region", () => {
    expect(readerLanguage("de")).toBe("de");
    expect(readerLanguage("de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7")).toBe("de");
    expect(readerLanguage("DE-at")).toBe("de");
  });

  it("takes English for every other language, and for none", () => {
    expect(readerLanguage(null)).toBe("en");
    expect(readerLanguage("")).toBe("en");
    expect(readerLanguage("*")).toBe("en");
    expect(readerLanguage("en")).toBe("en");
    expect(readerLanguage("fr-FR,fr;q=0.9")).toBe("en");
    expect(readerLanguage("deu")).toBe("en");
  });

  it("goes by quality when the list names both", () => {
    expect(readerLanguage("en;q=0.8, de")).toBe("de");
    expect(readerLanguage("de;q=0.5, en-GB")).toBe("en");
    expect(readerLanguage("fr, de;q=0.5")).toBe("de");
    expect(readerLanguage("fr, de;q=0.5, *;q=0.6")).toBe("en");
  });

  it("goes by order on a tie, as a browser lists the language picked first first", () => {
    expect(readerLanguage("de, en")).toBe("de");
    expect(readerLanguage("en, de")).toBe("en");
    expect(readerLanguage("de, *")).toBe("de");
  });

  it("leaves out a refused language, and an entry whose quality isn't a qvalue", () => {
    expect(readerLanguage("de;q=0")).toBe("en");
    expect(readerLanguage("de;q=0, *")).toBe("en");
    expect(readerLanguage("de;q=2")).toBe("en");
  });
});
