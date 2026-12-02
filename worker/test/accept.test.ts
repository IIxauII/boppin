import { describe, expect, it } from "vitest";
import { prefersMarkdown } from "../src/lib/accept";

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
    expect(prefersMarkdown("text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8")).toBe(false);
  });

  it("keeps HTML when the request wants it more, or refuses markdown", () => {
    expect(prefersMarkdown("text/html, text/markdown;q=0.9")).toBe(false);
    expect(prefersMarkdown("text/markdown;q=0")).toBe(false);
    expect(prefersMarkdown("text/markdown;q=0.4, text/*;q=0.5")).toBe(false);
  });

  it("goes by the most specific range for HTML, wherever it stands", () => {
    expect(prefersMarkdown("text/html;q=0.1, text/markdown;q=0.5, */*")).toBe(true);
  });

  it("skips an entry whose quality isn't a qvalue", () => {
    expect(prefersMarkdown("text/markdown;q=2")).toBe(false);
    expect(prefersMarkdown("text/markdown;q=abc")).toBe(false);
    expect(prefersMarkdown("text/markdown;q=")).toBe(false);
    expect(prefersMarkdown("text/html;q=5, text/markdown;q=0.3")).toBe(true);
  });
});
