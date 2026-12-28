import type { Language } from "@boppin/texts/website";

const HTML_RANGES: ReadonlyMap<string, number> = new Map([
  ["text/html", 2],
  ["text/*", 1],
  ["*/*", 0],
]);

// Only an explicit text/markdown counts: a browser's */* would otherwise tie with text/html and turn every page into
// markdown.
export function prefersMarkdown(accept: string | null): boolean {
  if (accept === null) return false;
  let markdown = 0;
  let html = 0;
  let htmlRange = -1;
  for (const entry of accept.split(",")) {
    const [range = "", ...params] = entry.split(";").map((part) => part.trim().toLowerCase());
    const q = quality(params);
    if (q === null) continue;
    if (range === "text/markdown") markdown = Math.max(markdown, q);
    // The most specific range that matches text/html gives its quality (RFC 9110, 12.5.1).
    const specificity = HTML_RANGES.get(range);
    if (specificity !== undefined) {
      if (specificity > htmlRange) {
        htmlRange = specificity;
        html = q;
      } else if (specificity === htmlRange) {
        html = Math.max(html, q);
      }
    }
  }
  // A tie goes to markdown, as in Cloudflare's Markdown for Agents.
  return markdown > 0 && markdown >= html;
}

/** On a tie the language listed first wins: browsers send the reader's picks in order, often without a q. */
export function readerLanguage(acceptLanguage: string | null): Language {
  const asked: Record<"de" | "en" | "*", { q: number; at: number } | undefined> = {
    de: undefined,
    en: undefined,
    "*": undefined,
  };
  for (const [at, entry] of (acceptLanguage ?? "").split(",").entries()) {
    const [range = "", ...params] = entry.split(";").map((part) => part.trim().toLowerCase());
    const q = quality(params);
    const primary = range.split("-")[0];
    if (q === null || (primary !== "de" && primary !== "en" && primary !== "*")) continue;
    const best = asked[primary];
    if (best === undefined || q > best.q) asked[primary] = { q, at };
  }
  const de = asked.de ?? asked["*"];
  const en = asked.en ?? asked["*"];
  if (de === undefined || de.q === 0) return "en";
  return en === undefined || de.q > en.q || (de.q === en.q && de.at < en.at) ? "de" : "en";
}

function quality(params: readonly string[]): number | null {
  const q = params.find((param) => /^q\s*=/u.test(param));
  if (q === undefined) return 1;
  const value = q.replace(/^q\s*=\s*/u, "");
  // A qvalue, by RFC 9110, 12.4.2.
  return /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/u.test(value) ? Number(value) : null;
}
