import { DurableObject } from "cloudflare:workers";
import type { MusicAppId } from "@boppin/catalog";
import { isRealMatch, liveLinks, type LiveMessage, type MusicAppLink, type Recording } from "@boppin/bop";
import { BopRows, type LookedDetails, type QueuedPlan, type StoredBop } from "./bop-rows";
import { listenerOf, listenerTagged, liveMessageText, socketTags } from "./live-messages";

export interface ReadBop extends StoredBop {
  /** When the running look's lock frees itself; null when no look holds it. */
  readonly lookUntil: number | null;
}

/** `until` is when the lock frees itself if the look never ends. */
export interface LookLock {
  readonly now: number;
  readonly until: number;
}

/**
 * A paste's look, wanted only while one of `forMusicApps` still has no real link once the paste is
 * stored. A paste that joins also wants it only when the bop was last checked at `dueIfCheckedBy`
 * or before.
 */
export interface PasteLookLock extends LookLock {
  readonly forMusicApps: readonly MusicAppId[];
  readonly dueIfCheckedBy: number;
}

/** The bop once a write is stored, and the queued finders among the offered ones it now wants asked. */
export interface Settled {
  readonly bop: StoredBop;
  readonly queued: readonly string[];
}

/** A look's wait for its queued finders' answers: the ones still out, and when the wait runs out. */
interface QueuedWait {
  readonly until: number;
  readonly finders: readonly string[];
}

const QUEUED_WAIT = "queuedWait";

/** `lookUntil` as `read` gives it. */
export function lookRunning(lookUntil: number | null, now: number): boolean {
  return lookUntil !== null && lookUntil > now;
}

/**
 * The one home of one bop, named by its share ID. The bop rules live in the bop store
 * (`src/bop-store.ts`) and `src/bop-rules.ts`; this object only keeps the rows (`src/bop-rows.ts`),
 * each write in one transaction.
 *
 * A look's lock is the object's alarm, set to when the lock frees itself. Each storage call holds
 * the object's input gate, so two pastes of one song make one bop, in either order, and twenty
 * openings start one look. A call that reads, awaits and then writes can still interleave with
 * another between its awaits: `queuedAnswered` keeps others out while it updates the wait.
 *
 * Open bop pages connect by WebSocket (Hibernation API) while a look runs. Each link the look
 * turns real goes to them in the call that stores it; the look's end, or its lock running out,
 * sends `done` and closes them.
 */
export class BopsObject extends DurableObject<Env> {
  private readonly rows = new BopRows(this.ctx);

  async read(): Promise<ReadBop | null> {
    const bop = this.rows.read();
    return bop === null ? null : { ...bop, lookUntil: await this.ctx.storage.getAlarm() };
  }

  /**
   * A join keeps the bop's details (an ISRC is only filled in). The store sends a paste here only
   * when its ISRC leads here, or it has none. With `look`, the paste's look takes the lock unless
   * another look holds it, the bop has nothing left to look for, or the paste joined a bop that
   * isn't due.
   */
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

  /** False when another look holds the lock, or there is no bop. */
  async startLook(now: number, until: number): Promise<boolean> {
    return this.rows.read() !== null && (await this.lock({ now, until }));
  }

  found(links: readonly MusicAppLink[]): StoredBop | null {
    if (this.rows.read() === null) return null;
    this.send({ type: "link", links: this.rows.add(links) });
    return this.rows.read();
  }

  /**
   * Ends the look: frees its lock and sends the open pages the links it made real, then `done`. The
   * lock it frees is taken to be its own: a look runs in its request's 30 s after the answer, and
   * the lock lasts 35 s. With `queue`, the lock and the pages wait instead for the answer of every
   * queued finder in it the bop wants, until `until` at most.
   */
  async finishLook(
    details: LookedDetails,
    links: readonly MusicAppLink[],
    queue: { readonly until: number; readonly finders: readonly QueuedPlan[] } | null = null,
  ): Promise<Settled | null> {
    if (this.rows.read() === null) return null;
    this.send({ type: "link", links: this.rows.finish(details, links) });
    const queued = queue === null ? [] : this.rows.wanted(queue.finders);
    if (queue === null || queued.length === 0) {
      await this.ctx.storage.deleteAlarm();
      this.sendDone();
    } else {
      const wait: QueuedWait = { until: queue.until, finders: queued };
      await this.ctx.storage.setAlarm(wait.until);
      await this.ctx.storage.put(QUEUED_WAIT, wait);
    }
    return { bop: this.rows.kept(), queued };
  }

  /**
   * A queued finder's answer: its links, and with `checkedAtMost` a check time no later than that,
   * nothing else changed. Ends the look's wait for `finder`, and in the same call starts the wait
   * for the `followers` the bop still wants, so the pages get `done` only after the last of them.
   */
  async queuedAnswered(
    finder: string,
    links: readonly MusicAppLink[],
    checkedAtMost: number | null,
    followers: readonly QueuedPlan[],
  ): Promise<Settled | null> {
    if (this.rows.read() === null) return null;
    this.send({ type: "link", links: this.rows.addQueued(links, checkedAtMost) });
    const queued = this.rows.wanted(followers);
    // Two lines can answer at the same moment, and the awaits between reading the wait and writing
    // it back would let one answer's write undo the other's: the look would then end only when its
    // wait runs out.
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

  /** A bop page's socket. A page that connects when no look runs gets the snapshot and `done` at once. */
  override async fetch(request: Request): Promise<Response> {
    const bop = this.rows.read();
    if (bop === null) return new Response("No such bop", { status: 404 });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response("Expected a WebSocket", { status: 426 });
    const { 0: client, 1: server } = new WebSocketPair();
    const listener = listenerOf(request);
    this.ctx.acceptWebSocket(server, socketTags(listener));
    server.send(liveMessageText({ type: "snapshot", links: liveLinks(bop.links) }, listener));
    if (!lookRunning(await this.ctx.storage.getAlarm(), Date.now())) this.sendDone();
    return new Response(null, { status: 101, webSocket: client });
  }

  /** The lock ran out before the look ended: the request running it died. */
  override async alarm(): Promise<void> {
    await this.ctx.storage.delete(QUEUED_WAIT);
    this.sendDone();
  }

  override webSocketMessage(): void {}

  override webSocketClose(socket: WebSocket, code: number): void {
    closeQuietly(socket, code === 1005 ? 1000 : code);
  }

  private async lock(look: LookLock): Promise<boolean> {
    if (lookRunning(await this.ctx.storage.getAlarm(), look.now)) return false;
    await this.ctx.storage.setAlarm(look.until);
    return true;
  }

  private send(message: LiveMessage): void {
    if (message.type !== "done" && message.links.length === 0) return;
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(liveMessageText(message, listenerTagged(this.ctx.getTags(socket))));
      } catch {
        // A page that went away; its close arrives on its own.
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
