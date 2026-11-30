// Only an explicit text/markdown counts for markdown: a browser's */* would otherwise tie with
// text/html and turn every page into markdown. A tie between the two goes to markdown, as
// Cloudflare's Markdown for Agents does for "text/markdown as one of the options".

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

/** Null for a q that isn't a qvalue (RFC 9110, 12.4.2): the entry is skipped. */
function quality(params: readonly string[]): number | null {
  const q = params.find((param) => /^q\s*=/.test(param));
  if (q === undefined) return 1;
  const value = q.replace(/^q\s*=\s*/, "");
  return /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(value) ? Number(value) : null;
}
