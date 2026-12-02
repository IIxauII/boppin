import { DurableObject } from "cloudflare:workers";
import type { AppId } from "@boppin/catalog";
import { isRealMatch, liveLinks, type LiveLink, type LiveMessage, type MatchKind, type AppLink, type Recording } from "@boppin/bop";

/** Without the search links, which the store builds on read. */
export interface StoredBop {
  recording: Recording;
  links: AppLink[];
}

export interface ReadBop extends StoredBop {
  /** When the running look's lock frees itself; null when no look holds it. */
  lookUntil: number | null;
}

/** `until` is when the lock frees itself if the look never ends. */
export interface LookLock {
  now: number;
  until: number;
}

/**
 * A paste's look, wanted only while one of `forApps` still has no real link once the paste is
 * stored. A paste that joins also wants it only when the bop was last checked at `dueIfCheckedBy`
 * or before.
 */
export interface PasteLookLock extends LookLock {
  forApps: readonly AppId[];
  dueIfCheckedBy: number;
}

export type LookedDetails = Omit<Recording, "id" | "createdAt">;

/** A queued finder the bop is to wait for, wanted only while one of `apps` has no real link. */
export interface QueuedPlan {
  finder: string;
  apps: readonly AppId[];
}

/** The bop once a write is stored, and the queued finders among the offered ones it now wants asked. */
export interface Settled {
  bop: StoredBop;
  queued: string[];
}

/** A look's wait for its queued finders' answers: the ones still out, and when the wait runs out. */
interface QueuedWait {
  until: number;
  finders: string[];
}

const QUEUED_WAIT = "queuedWait";

/** `lookUntil` as `read` gives it. */
export function lookRunning(lookUntil: number | null, now: number): boolean {
  return lookUntil !== null && lookUntil > now;
}

/**
 * The one home of one bop, named by its share ID. The bop rules live in the bop store
 * (`src/bop-store.ts`); this object only keeps the rows, each write in one transaction.
 *
 * The tables are made by the first write, so a visit to a made-up share link leaves no object behind.
 *
 * A look's lock is the object's alarm, set to when the lock frees itself. Each storage call holds
 * the object's input gate, so two pastes of one song make one bop, in either order, and twenty
 * openings start one look. A call that reads, awaits and then writes can still interleave with
 * another between its awaits: `queuedAnswered` keeps others out while it updates the wait.
 *
 * Open share pages connect by WebSocket (Hibernation API) while a look runs. Each link the look
 * turns real goes to them in the call that stores it; the look's end, or its lock running out,
 * sends `done` and closes them.
 */
export class BopObject extends DurableObject<Env> {
  async read(): Promise<ReadBop | null> {
    const bop = this.rows();
    return bop === null ? null : { ...bop, lookUntil: await this.ctx.storage.getAlarm() };
  }

  /**
   * A join keeps the bop's details (an ISRC is only filled in). The store sends a paste here only
   * when its ISRC leads here, or it has none. With `look`, the paste's look takes the lock unless
   * another look holds it, the bop has nothing left to look for, or the paste joined a bop that
   * isn't due.
   */
  async record(recording: Recording, links: readonly AppLink[], look: PasteLookLock | null): Promise<{ bop: StoredBop; joined: boolean; started: boolean }> {
    const { joined, madeReal } = this.ctx.storage.transactionSync(() => {
      this.makeTables();
      const sql = this.ctx.storage.sql;
      const made = sql.exec(
        `INSERT INTO bop (id, isrc, title, artist, album, duration_ms, artwork_url, created_at, checked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
        recording.id,
        recording.isrc,
        recording.title,
        recording.artist,
        recording.album,
        recording.durationMs,
        recording.artworkUrl,
        recording.createdAt,
        recording.checkedAt,
      ).rowsWritten;
      // A joining paste's ISRC leads here in the index, so a bop without one takes it: an earlier
      // re-check may have claimed it there and then failed to store it.
      if (made === 0 && recording.isrc !== null) sql.exec("UPDATE bop SET isrc = ? WHERE isrc IS NULL", recording.isrc);
      return { joined: made === 0, madeReal: this.addLinks(links) };
    });
    // A join can add a link while another look's pages are listening.
    if (joined) this.send({ type: "link", links: madeReal });
    const bop = this.rows()!;
    const real = new Set(bop.links.filter((link) => isRealMatch(link.match)).map((link) => link.provider));
    const wanted = look !== null && look.forApps.some((app) => !real.has(app)) && (!joined || bop.recording.checkedAt <= look.dueIfCheckedBy);
    return { bop, joined, started: wanted && (await this.lock(look)) };
  }

  /** False when another look holds the lock, or there is no bop. */
  async startLook(now: number, until: number): Promise<boolean> {
    if (this.rows() === null) return false;
    return this.lock({ now, until });
  }

  found(links: readonly AppLink[]): StoredBop | null {
    if (this.rows() === null) return null;
    this.send({ type: "link", links: this.ctx.storage.transactionSync(() => this.addLinks(links)) });
    return this.rows();
  }

  /**
   * Ends the look: frees its lock and sends the open pages the links it made real, then `done`. The
   * lock it frees is taken to be its own: a look runs in its request's 30 s after the answer, and
   * the lock lasts 35 s. With `queue`, the lock and the pages wait instead for the answer of every
   * queued finder in it the bop wants, until `until` at most.
   */
  async finishLook(details: LookedDetails, links: readonly AppLink[], queue: { until: number; finders: readonly QueuedPlan[] } | null = null): Promise<Settled | null> {
    if (this.rows() === null) return null;
    const madeReal = this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        `UPDATE bop SET title = ?, artist = ?, album = ?, duration_ms = ?, artwork_url = ?, checked_at = ?, isrc = COALESCE(isrc, ?)`,
        details.title,
        details.artist,
        details.album,
        details.durationMs,
        details.artworkUrl,
        details.checkedAt,
        details.isrc,
      );
      return this.addLinks(links);
    });
    this.send({ type: "link", links: madeReal });
    const queued = queue === null ? [] : this.wanted(queue.finders);
    if (queue === null || queued.length === 0) {
      await this.ctx.storage.deleteAlarm();
      this.sendDone();
    } else {
      const wait: QueuedWait = { until: queue.until, finders: queued };
      await this.ctx.storage.setAlarm(wait.until);
      await this.ctx.storage.put(QUEUED_WAIT, wait);
    }
    return { bop: this.rows()!, queued };
  }

  /**
   * A queued finder's answer: its links, and with `checkedAtMost` a check time no later than that,
   * nothing else changed. Ends the look's wait for `finder`, and in the same call starts the wait
   * for the `followers` the bop still wants, so the pages get `done` only after the last of them.
   */
  async queuedAnswered(finder: string, links: readonly AppLink[], checkedAtMost: number | null, followers: readonly QueuedPlan[]): Promise<Settled | null> {
    if (this.rows() === null) return null;
    const madeReal = this.ctx.storage.transactionSync(() => {
      if (checkedAtMost !== null) this.ctx.storage.sql.exec("UPDATE bop SET checked_at = MIN(checked_at, ?)", checkedAtMost);
      return this.addLinks(links);
    });
    this.send({ type: "link", links: madeReal });
    const queued = this.wanted(followers);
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
    return { bop: this.rows()!, queued };
  }

  /** A share page's socket. A page that connects when no look runs gets the snapshot and `done` at once. */
  override async fetch(request: Request): Promise<Response> {
    const bop = this.rows();
    if (bop === null) return new Response("No such bop", { status: 404 });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    const snapshot: LiveMessage = { type: "snapshot", links: liveLinks(bop.links) };
    server.send(JSON.stringify(snapshot));
    if (!lookRunning(await this.ctx.storage.getAlarm(), Date.now())) this.sendDone();
    return new Response(null, { status: 101, webSocket: client });
  }

  /** The lock ran out before the look ended: the request running it died. */
  override async alarm(): Promise<void> {
    // "musicBrainzWait" is what a look that ended before the lines replaced the MusicBrainz line left behind.
    await this.ctx.storage.delete([QUEUED_WAIT, "musicBrainzWait"]);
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
    const text = JSON.stringify(message);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(text);
      } catch {
        // A page that went away; its close arrives on its own.
      }
    }
  }

  private sendDone(): void {
    this.send({ type: "done" });
    for (const socket of this.ctx.getWebSockets()) closeQuietly(socket, 1000, "done");
  }

  private wanted(plans: readonly QueuedPlan[]): string[] {
    const real = new Set(this.ctx.storage.sql.exec<{ provider: AppId }>("SELECT provider FROM link WHERE match != 'search'").toArray().map((row) => row.provider));
    return plans.filter((plan) => plan.apps.some((app) => !real.has(app))).map((plan) => plan.finder);
  }

  private rows(): StoredBop | null {
    if (!this.hasTables()) return null;
    const [row] = this.ctx.storage.sql.exec<BopRow>("SELECT * FROM bop").toArray();
    if (row === undefined) return null;
    const links = this.ctx.storage.sql.exec<LinkRow>("SELECT provider, provider_id, url, match FROM link").toArray();
    return {
      recording: {
        id: row.id,
        isrc: row.isrc,
        title: row.title,
        artist: row.artist,
        album: row.album,
        durationMs: row.duration_ms,
        artworkUrl: row.artwork_url,
        createdAt: row.created_at,
        checkedAt: row.checked_at,
      },
      links: links.map((link) => ({ provider: link.provider, providerId: link.provider_id, url: link.url, match: link.match })),
    };
  }

  private hasTables(): boolean {
    return this.ctx.storage.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'bop'").toArray().length > 0;
  }

  /** Both tables are WITHOUT ROWID: each then takes one page fewer, and a bop is mostly its tables. */
  private makeTables(): void {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS bop (
        id          TEXT PRIMARY KEY,
        isrc        TEXT,
        title       TEXT NOT NULL,
        artist      TEXT NOT NULL,
        album       TEXT,
        duration_ms INTEGER,
        artwork_url TEXT,
        created_at  INTEGER NOT NULL,
        checked_at  INTEGER NOT NULL
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS link (
        provider    TEXT PRIMARY KEY,
        provider_id TEXT,
        url         TEXT NOT NULL,
        match       TEXT NOT NULL CHECK (match IN ('source', 'isrc', 'fuzzy', 'search'))
      ) WITHOUT ROWID;`);
  }

  /** A real link is never replaced; a stored search link is replaced by a real one. Returns the real links that are new. */
  private addLinks(links: readonly AppLink[]): LiveLink[] {
    const madeReal: AppLink[] = [];
    for (const link of links) {
      const written = this.ctx.storage.sql.exec(
        `INSERT INTO link (provider, provider_id, url, match) VALUES (?, ?, ?, ?)
         ON CONFLICT (provider) DO UPDATE SET provider_id = excluded.provider_id, url = excluded.url, match = excluded.match
           WHERE link.match = 'search'`,
        link.provider,
        link.providerId,
        link.url,
        link.match,
      ).rowsWritten;
      if (written > 0) madeReal.push(link);
    }
    return liveLinks(madeReal);
  }
}

function closeQuietly(socket: WebSocket, code: number, reason?: string): void {
  try {
    socket.close(code, reason);
  } catch {
    // Already closed.
  }
}

type BopRow = {
  id: string;
  isrc: string | null;
  title: string;
  artist: string;
  album: string | null;
  duration_ms: number | null;
  artwork_url: string | null;
  created_at: number;
  checked_at: number;
};

type LinkRow = {
  provider: AppId;
  provider_id: string | null;
  url: string;
  match: MatchKind;
};
