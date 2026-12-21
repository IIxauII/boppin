import { BOP_PAGE_RULES } from "../rules/bop-page-rules";
import type { SentLink } from "./music-app-button";
import { pageSays } from "./page-says";

interface Found {
  readonly link: SentLink;
  readonly at: number;
}

// A desktop's background tab keeps its socket, so the Auto-open of a link it sends meanwhile waits for the person to
// come back, even past the end of listening.
let leftAt: number | null = null;
let held: Found[] = [];

function autoOpen({ musicApp, url }: SentLink, takenAt: number): void {
  const saved = pageSays("auto-open");
  const reader = { savedMusicApp: saved === "" ? null : saved, maker: document.body.dataset.address !== undefined };
  if (BOP_PAGE_RULES.autoOpens(reader, { musicApp, real: true }, takenAt)) location.replace(url);
}

function take(found: Found, backAt: number | null): void {
  const takenAt = BOP_PAGE_RULES.takesAt(found.at, leftAt, backAt);
  if (takenAt === null) held.push(found);
  else autoOpen(found.link, takenAt);
}

export function autoOpenOrHold(link: SentLink): void {
  take({ link, at: performance.now() }, null);
}

export function personLeft(): void {
  leftAt = performance.now();
}

export function personCameBack(at: number): void {
  const waiting = held;
  held = [];
  for (const found of waiting) take(found, at);
  leftAt = null;
}
