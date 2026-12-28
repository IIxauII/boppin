import { anyCase } from "./any-case";

export interface LinkUrl {
  readonly host: string;
  readonly segments: readonly string[];
  readonly url: URL;
}

export function linkUrl(url: URL): LinkUrl {
  return {
    host: url.hostname.toLowerCase(),
    segments: url.pathname.split("/").filter((segment) => segment.length > 0),
    url,
  };
}

export function hasSubdomain(host: string, suffix: string): boolean {
  return host.endsWith(suffix) && host.length > suffix.length && !host.startsWith(".") && !host.includes("..");
}

const TRAILING_PUNCTUATION = new Set([".", ",", ";", ":", "!", "?", ")", "]", "}"]);

export function trimTrailingPunctuation(raw: string): string {
  let end = raw.length;
  while (end > 0) {
    const char = raw[end - 1];
    if (char === undefined || !TRAILING_PUNCTUATION.has(char)) break;
    end -= 1;
  }
  return end === raw.length ? raw : raw.slice(0, end);
}

export const LINK_PATTERN = anyCase(/(?:^|[\s([<{"'])(https?:\/\/[^\s<>"']+)/u);

/** Share text wraps links in punctuation: "…/track/123." or "(…/track/123)". */
export function linkTextIn(text: string): string | null {
  const match = LINK_PATTERN.exec(text)?.[1];
  return match === undefined ? null : trimTrailingPunctuation(match);
}

export function linkIn(text: string): LinkUrl | null {
  const link = linkTextIn(text);
  return link !== null && URL.canParse(link) ? linkUrl(new URL(link)) : null;
}
