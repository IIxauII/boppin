import type { LiveLink, LiveMessage } from "@boppin/bop";
import { BOP_PAGE_RULES } from "../rules/bop-page-rules";
import { readBop } from "../rules/read-answers";
import { atTime } from "./at-time";
import { autoOpenOrHold, personCameBack, personLeft } from "./auto-open";
import { connect, disconnect } from "./live-socket";
import { shows, turnReal } from "./music-app-button";
import { pageSays } from "./page-says";

let listening = true;
let doneAt: number | null = null;

function stop(): void {
  listening = false;
  disconnect();
}

function apply(links: readonly LiveLink[], sentAt: number): void {
  for (const link of links) {
    if (!BOP_PAGE_RULES.replaces(link, sentAt, doneAt, shows)) continue;
    turnReal(link);
    autoOpenOrHold(link);
  }
}

function receive(message: LiveMessage): void {
  const now = performance.now();
  if (message.type === "done") doneAt = now;
  else apply(message.links, now);
  if (now >= BOP_PAGE_RULES.stopsListeningAt(doneAt)) stop();
}

async function askForLinks(): Promise<void> {
  const response = await fetch(pageSays("bop"));
  const read = readBop(await response.text());
  if (!("bop" in read)) return;
  apply(
    read.bop.musicApps.filter((musicApp) => musicApp.real),
    performance.now(),
  );
}

// iOS kills a background page's socket within 12 s (#63), so a page coming back asks for the links found meanwhile and
// opens the socket again.
function comeBack(): void {
  const askedAt = performance.now();
  personCameBack(askedAt);
  if (!listening) return;
  // A timer held back in the background may not have fired yet.
  if (!BOP_PAGE_RULES.asksOnComingBack(askedAt, doneAt)) {
    stop();
    return;
  }
  // Safari says a socket it killed is still open, until it tells its close.
  disconnect();
  connect(receive);
  // Safari may never connect a socket opened after the background (WebKit bug 308073, reported for addresses on a
  // local network), where a fetch still works.
  askForLinks().catch(() => {});
}

export function startLiveLinks(): void {
  if (pageSays("live") === "") return;
  if (document.visibilityState === "hidden") personLeft();
  atTime(BOP_PAGE_RULES.stopsListeningAt(null), stop);
  connect(receive);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") comeBack();
    else personLeft();
  });
}
