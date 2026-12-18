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

/** An http(s) link anywhere in text. The paste box's script reads links by it too. */
export const LINK_PATTERN = anyCase(/https?:\/\/[^\s<>"']+/u);

/** The first http(s) link in `text`, as text. Share text wraps links in punctuation: "…/track/123." or "(…/track/123)". */
export function linkTextIn(text: string): string | null {
  return LINK_PATTERN.exec(text)?.[0]?.replace(/[.,;:!?)\]}]+$/u, "") ?? null;
}

/** For a link a music app answered with: read the way a pasted one is, so both give one pasted-link key. */
export function linkIn(text: string): LinkUrl | null {
  const link = linkTextIn(text);
  return link !== null && URL.canParse(link) ? linkUrl(new URL(link)) : null;
}
