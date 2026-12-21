import type { LiveMessage } from "@boppin/bop";
import { readLiveMessage } from "../rules/read-answers";
import { pageSays } from "./page-says";

let socket: WebSocket | null = null;

// No retry when the socket fails: the links are stored, and coming back or a reload shows them.
export function connect(receive: (message: LiveMessage) => void): void {
  let opened: WebSocket;
  try {
    opened = new WebSocket(location.origin.replace(/^http/u, "ws") + pageSays("live"));
  } catch {
    return;
  }
  socket = opened;
  opened.addEventListener("message", (event: MessageEvent<unknown>) => {
    const message = readLiveMessage(String(event.data));
    if (socket === opened && message !== null) receive(message);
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
