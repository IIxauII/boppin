import { pageSays } from "./page-says";

let socket: WebSocket | null = null;

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

// No retry when the socket fails: the links are stored, and coming back or a reload shows them.
export function connect(receive: (message: unknown) => void): void {
  let opened: WebSocket;
  try {
    opened = new WebSocket(location.origin.replace(/^http/u, "ws") + pageSays("live"));
  } catch {
    return;
  }
  socket = opened;
  opened.addEventListener("message", (event: MessageEvent<unknown>) => {
    const message = parsed(String(event.data));
    if (socket === opened && message !== undefined) receive(message);
  });
  opened.addEventListener("close", () => {
    if (socket === opened) socket = null;
  });
}

export function disconnect(): void {
  const open = socket;
  socket = null;
  open?.close();
}
