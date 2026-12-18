import { BOP_PAGE_RULES, type AutoOpenReader, type ButtonShows } from "../bop-page-rules";

export interface LiveLinksOf {
  readonly live: string;
  readonly links: string;
  readonly reader: AutoOpenReader;
  /** The words around a music app's name in "Open in Spotify". */
  readonly openIn: readonly [before: string, after: string];
}

interface SentLink {
  readonly musicApp: string;
  readonly url: string;
}

const buttonOf = (musicApp: string) =>
  document.querySelector<HTMLAnchorElement>(`a.music-app[data-music-app="${musicApp}"]`);

function shows(musicApp: string): ButtonShows {
  const button = buttonOf(musicApp);
  if (!button) return "no button";
  return button.classList.contains("is-search") ? "search link" : "real link";
}

function srOnly(text: string): HTMLElement[] {
  if (text === "") return [];
  const span = document.createElement("span");
  span.className = "sr-only";
  span.textContent = text;
  return [span];
}

function drawReal({ musicApp, url }: SentLink, [before, after]: LiveLinksOf["openIn"]): void {
  const button = buttonOf(musicApp);
  if (!button) return;
  button.href = url;
  button.querySelector(".name")?.replaceChildren(...srOnly(before), button.dataset.name ?? "", ...srOnly(after));
  button.classList.remove("is-search");
}

function parsed(message: string): unknown {
  try {
    return JSON.parse(message);
  } catch {
    return null;
  }
}

// iOS kills a background page's socket within 12 s (#63), so a page coming back asks for the links found meanwhile and
// opens the socket again.
export function listen({ live, links: linksPath, reader, openIn }: LiveLinksOf): void {
  let listening = true;
  let socket: WebSocket | null = null;
  let doneAt: number | null = null;
  // A desktop's background tab keeps its socket, so the Auto-open of a link it sends meanwhile waits for the person to
  // come back, even past the end of listening.
  let leftAt = document.visibilityState === "hidden" ? performance.now() : null;
  let held: { readonly link: SentLink; readonly at: number }[] = [];
  const timer = setTimeout(stop, Math.max(0, BOP_PAGE_RULES.stopsListeningAt(null) - performance.now()));

  function autoOpen(link: SentLink, takenAt: number): void {
    if (BOP_PAGE_RULES.autoOpens(reader, { musicApp: link.musicApp, real: true }, takenAt)) location.replace(link.url);
  }
  function apply(links: readonly unknown[], sentAt: number): void {
    for (const sent of links) {
      if (!BOP_PAGE_RULES.replaces(sent, sentAt, doneAt, shows)) continue;
      const link = sent as SentLink;
      drawReal(link, openIn);
      const now = performance.now();
      const takenAt = BOP_PAGE_RULES.takesAt(now, leftAt, null);
      if (takenAt === null) held.push({ link, at: now });
      else autoOpen(link, takenAt);
    }
  }
  function disconnect(): void {
    if (!socket) return;
    socket.onmessage = socket.onclose = null;
    socket.close();
    socket = null;
  }
  function stop(): void {
    listening = false;
    clearTimeout(timer);
    disconnect();
  }
  // No retry when the socket fails: the links are stored, and coming back or a reload shows them.
  function connect(): void {
    try {
      socket = new WebSocket(location.origin.replace(/^http/u, "ws") + live);
    } catch {
      return;
    }
    socket.onmessage = (event: MessageEvent<string>) => {
      const message = parsed(event.data);
      if (message === null || !listening) return;
      const now = performance.now();
      if ((message as { type?: unknown }).type === "done") doneAt = now;
      apply(BOP_PAGE_RULES.linksIn(message), now);
      if (now >= BOP_PAGE_RULES.stopsListeningAt(doneAt)) stop();
    };
    socket.onclose = () => {
      socket = null;
    };
  }
  connect();

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") {
      leftAt = performance.now();
      return;
    }
    const askedAt = performance.now();
    const left = leftAt;
    const waiting = held;
    leftAt = null;
    held = [];
    for (const { link, at } of waiting) autoOpen(link, BOP_PAGE_RULES.takesAt(at, left, askedAt) ?? askedAt);
    if (!listening) return;
    // A timer held back in the background may not have fired yet.
    if (!BOP_PAGE_RULES.asksOnComingBack(askedAt, doneAt)) {
      stop();
      return;
    }
    // Safari says a socket it killed is still open, until it tells its close.
    disconnect();
    connect();
    // Safari may never connect a socket opened after the background (WebKit bug 308073, reported for addresses on a
    // local network), where a fetch still works.
    fetch(linksPath, { headers: { Accept: "application/json" } })
      .then(async (response) => (response.ok ? ((await response.json()) as { links?: unknown }) : null))
      .then((answer) => {
        if (Array.isArray(answer?.links)) apply(answer.links, performance.now());
      })
      .catch(() => {});
  });
}
