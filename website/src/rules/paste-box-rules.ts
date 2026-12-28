import { ISRC_PATTERN, LINK_PATTERN } from "@boppin/paste";
import { RULES } from "./look";

export type Arrived = "typed" | "pasted";

export type OnArrival = "bop" | "link row" | "isrc row" | "no row";

interface PasteBoxRules {
  readonly takes: (text: string) => boolean;
  readonly isLink: (text: string) => boolean;
  readonly songsAskedFor: (text: string) => string | null;
  readonly onArrival: (text: string, arrived: Arrived) => OnArrival;
}

export const PASTE_BOX_RULES: PasteBoxRules = {
  takes(text) {
    return text.length <= RULES.longestPaste;
  },
  // A bare host and path is not a link here: telling a known host from will.i.am takes the server's list.
  isLink(text) {
    return LINK_PATTERN.test(text) || text.slice(0, 8).toLowerCase() === "spotify:" || ISRC_PATTERN.test(text);
  },
  songsAskedFor(text) {
    const words = text.trim();
    return !PASTE_BOX_RULES.takes(text) ||
      Array.from(words).length < RULES.songSearchLetters ||
      PASTE_BOX_RULES.isLink(words)
      ? null
      : words;
  },
  onArrival(text, arrived) {
    const trimmed = text.trim();
    if (!PASTE_BOX_RULES.takes(text) || !PASTE_BOX_RULES.isLink(trimmed)) return "no row";
    if (arrived === "pasted") return "bop";
    return ISRC_PATTERN.test(trimmed) ? "isrc row" : "link row";
  },
};
