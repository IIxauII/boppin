import { DurableObject } from "cloudflare:workers";
import type { MusicAppId } from "@boppin/catalog";
import { isRealMatch, liveLinks, type LiveMessage, type MusicAppLink, type Recording } from "@boppin/bop";
import { BopRows, type LookedDetails, type QueuedPlan, type StoredBop } from "./bop-rows";
import { liveMessageText } from "./live-messages";

export interface ReadBop extends StoredBop {
  readonly lookUntil: number | null;
}

export interface LookLock {
  readonly now: number;
  readonly until: number;
}

export interface PasteLookLock extends LookLock {
  readonly forMusicApps: readonly MusicAppId[];
  readonly dueIfCheckedBy: number;
}

export interface Settled {
  readonly bop: StoredBop;
  readonly queued: readonly string[];
}

interface QueuedWait {
  readonly until: number;
  readonly finders: readonly string[];
}

const QUEUED_WAIT = "queuedWait";

export const MAX_SOCKETS = 200;

export function lookRunning(lookUntil: number | null, now: number): boolean {
  return lookUntil !== null && lookUntil > now;
}

export class BopsObject extends DurableObject<Env> {
  private readonly rows = new BopRows(this.ctx);

  async read(): Promise<ReadBop | null> {
    const bop = this.rows.read();
    return bop === null ? null : { ...bop, lookUntil: await this.ctx.storage.getAlarm() };
  }

  async record(
    recording: Recording,
    links: readonly MusicAppLink[],
    look: PasteLookLock | null,
  ): Promise<{ bop: StoredBop; joined: boolean; started: boolean }> {
    const { joined, madeReal } = this.rows.record(recording, links);
    // A join can add a link while another look's pages are listening.
    if (joined) this.send({ type: "link", links: madeReal });
    const bop = this.rows.kept();
    const real = new Set(bop.links.filter((link) => isRealMatch(link.match)).map((link) => link.musicApp));
    const wanted =
      look !== null &&
      look.forMusicApps.some((musicApp) => !real.has(musicApp)) &&
      (!joined || bop.recording.checkedAt <= look.dueIfCheckedBy);
    return { bop, joined, started: wanted && (await this.lock(look)) };
  }

  async startLook(now: number, until: number): Promise<boolean> {
    return this.rows.read() !== null && (await this.lock({ now, until }));
  }

  found(links: readonly MusicAppLink[]): StoredBop | null {
    if (this.rows.read() === null) return null;
    this.send({ type: "link", links: this.rows.add(links) });
    return this.rows.read();
  }

  async finishLook(
    details: LookedDetails,
    links: readonly MusicAppLink[],
    lockUntil: number,
    queue: { readonly until: number; readonly finders: readonly QueuedPlan[] } | null = null,
  ): Promise<Settled | null> {
    if (this.rows.read() === null) return null;
    this.send({ type: "link", links: this.rows.finish(details, links) });
    let queued: string[] = [];
    await this.ctx.blockConcurrencyWhile(async () => {
      // A look that outlived its lock must not clear a newer look's lock or enqueue duplicate finders.
      const own = (await this.ctx.storage.getAlarm()) === lockUntil;
      if (!own) return;
      const wanted = queue === null ? [] : this.rows.wanted(queue.finders);
      if (queue === null || wanted.length === 0) {
        await this.ctx.storage.delete(QUEUED_WAIT);
        await this.ctx.storage.deleteAlarm();
        this.sendDone();
      } else {
        queued = wanted;
        const wait: QueuedWait = { until: queue.until, finders: wanted };
        await this.ctx.storage.put(QUEUED_WAIT, wait);
        await this.ctx.storage.setAlarm(wait.until);
      }
    });
    return { bop: this.rows.kept(), queued };
  }

  async queuedAnswered(
    finder: string,
    links: readonly MusicAppLink[],
    checkedAtMost: number | null,
    followers: readonly QueuedPlan[],
  ): Promise<Settled | null> {
    if (this.rows.read() === null) return null;
    this.send({ type: "link", links: this.rows.addQueued(links, checkedAtMost) });
    const queued = this.rows.wanted(followers);
    // Two lines can answer at the same moment, and the second read before the write lets the other's call in, so one
    // answer's write would undo the other's.
    await this.ctx.blockConcurrencyWhile(async () => {
      const wait = await this.ctx.storage.get<QueuedWait>(QUEUED_WAIT);
      if (wait === undefined) return;
      // Once the wait ran out, the lock may be another look's.
      const own = (await this.ctx.storage.getAlarm()) === wait.until;
      const finders = [...new Set([...wait.finders.filter((name) => name !== finder), ...queued])];
      if (own && finders.length > 0) {
        await this.ctx.storage.put(QUEUED_WAIT, { until: wait.until, finders } satisfies QueuedWait);
      } else {
        await this.ctx.storage.delete(QUEUED_WAIT);
        if (own) {
          await this.ctx.storage.deleteAlarm();
          this.sendDone();
        }
      }
    });
    return { bop: this.rows.kept(), queued };
  }

  override async fetch(request: Request): Promise<Response> {
    const bop = this.rows.read();
    if (bop === null) return new Response("No such bop", { status: 404 });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response("Expected a WebSocket", { status: 426, headers: { Upgrade: "websocket" } });
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response("Too many connections", { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.send(liveMessageText({ type: "snapshot", links: liveLinks(bop.links) }));
    if (!lookRunning(await this.ctx.storage.getAlarm(), Date.now())) this.sendDone();
    return new Response(null, { status: 101, webSocket: client });
  }

  override async alarm(): Promise<void> {
    await this.ctx.storage.delete(QUEUED_WAIT);
    this.sendDone();
  }

  override webSocketMessage(socket: WebSocket): void {
    closeQuietly(socket, 1008, "unexpected message");
  }

  override webSocketClose(socket: WebSocket, code: number): void {
    closeQuietly(socket, code === 1005 || code === 1006 || code === 1015 ? 1000 : code);
  }

  private lock(look: LookLock): Promise<boolean> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const alarm = await this.ctx.storage.getAlarm();
      if (lookRunning(alarm, look.now)) return false;
      if (alarm !== null) await this.ctx.storage.delete(QUEUED_WAIT);
      await this.ctx.storage.setAlarm(look.until);
      return true;
    });
  }

  private send(message: LiveMessage): void {
    if (message.type !== "done" && message.links.length === 0) return;
    const text = liveMessageText(message);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(text);
      } catch {
        // The page went away, and its close arrives on its own.
      }
    }
  }

  private sendDone(): void {
    this.send({ type: "done" });
    for (const socket of this.ctx.getWebSockets()) closeQuietly(socket, 1000, "done");
  }
}

function closeQuietly(socket: WebSocket, code: number, reason?: string): void {
  try {
    socket.close(code, reason);
  } catch {
    // Already closed.
  }
}
