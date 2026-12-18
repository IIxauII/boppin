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

export const LINK_PATTERN = anyCase(/https?:\/\/[^\s<>"']+/u);

/** Share text wraps links in punctuation: "…/track/123." or "(…/track/123)". */
export function linkTextIn(text: string): string | null {
  return LINK_PATTERN.exec(text)?.[0]?.replace(/[.,;:!?)\]}]+$/u, "") ?? null;
}

export function linkIn(text: string): LinkUrl | null {
  const link = linkTextIn(text);
  return link !== null && URL.canParse(link) ? linkUrl(new URL(link)) : null;
}
