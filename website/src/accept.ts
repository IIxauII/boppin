// Only an explicit text/markdown counts for markdown: a browser's */* would otherwise tie with
// text/html and turn every page into markdown. A tie between the two goes to markdown, as
// Cloudflare's Markdown for Agents does for "text/markdown as one of the options".

import type { Language } from "@boppin/texts/website";

const HTML_RANGES: Record<string, number> = { "text/html": 2, "text/*": 1, "*/*": 0 };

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
    const specificity = HTML_RANGES[range];
    if (specificity !== undefined && specificity > htmlRange) {
      htmlRange = specificity;
      html = q;
    }
  }
  return markdown > 0 && markdown >= html;
}

/** The paste box's script asks for JSON by name; a browser's own form post never does. */
export function asksForJson(accept: string | null): boolean {
  if (accept === null) return false;
  return accept.split(",").some((entry) => {
    const [range = "", ...params] = entry.split(";").map((part) => part.trim().toLowerCase());
    return range === "application/json" && (quality(params) ?? 0) > 0;
  });
}

/**
 * German for a request that asks for German, English otherwise: the language boppin is written in.
 * Between the two, the higher quality wins, and on a tie the one listed first: browsers send the
 * reader's picks in order, often without a q. `*` counts for a language the list doesn't name.
 */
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

/** Null for a q that isn't a qvalue (RFC 9110, 12.4.2): the entry is skipped. */
function quality(params: readonly string[]): number | null {
  const q = params.find((param) => /^q\s*=/u.test(param));
  if (q === undefined) return 1;
  const value = q.replace(/^q\s*=\s*/u, "");
  return /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/u.test(value) ? Number(value) : null;
}
