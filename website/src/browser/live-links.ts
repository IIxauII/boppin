import { BOP_PAGE_RULES } from "../rules/bop-page-rules";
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

function fieldOf(sent: unknown, name: string): unknown {
  return typeof sent === "object" && sent !== null ? Reflect.get(sent, name) : undefined;
}

function apply(links: unknown, sentAt: number): void {
  if (!Array.isArray(links)) return;
  for (const link of links) {
    const musicApp = fieldOf(link, "musicApp");
    const url = fieldOf(link, "url");
    if (typeof musicApp !== "string" || typeof url !== "string") continue;
    if (!BOP_PAGE_RULES.replaces(link, sentAt, doneAt, shows)) continue;
    turnReal({ musicApp, url });
    autoOpenOrHold({ musicApp, url });
  }
}

function receive(message: unknown): void {
  const now = performance.now();
  if (fieldOf(message, "type") === "done") doneAt = now;
  apply(BOP_PAGE_RULES.linksIn(message), now);
  if (now >= BOP_PAGE_RULES.stopsListeningAt(doneAt)) stop();
}

async function askForLinks(): Promise<void> {
  const response = await fetch(pageSays("links"), { headers: { Accept: "application/json" } });
  if (response.ok) apply(fieldOf(await response.json(), "links"), performance.now());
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
  setTimeout(stop, Math.max(0, BOP_PAGE_RULES.stopsListeningAt(null) - performance.now()));
  connect(receive);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") comeBack();
    else personLeft();
  });
}
