import type { MusicAppId } from "@boppin/catalog";
import { liveLinks, type LiveLink, type MatchKind, type MusicAppLink, type Recording } from "@boppin/bop";

/** Without the search links, which the store builds on read. */
export interface StoredBop {
  readonly recording: Recording;
  readonly links: readonly MusicAppLink[];
}

export type LookedDetails = Omit<Recording, "id" | "createdAt">;

/** A queued finder the bop is to wait for, wanted only while one of `musicApps` has no real link. */
export interface QueuedPlan {
  readonly finder: string;
  readonly musicApps: readonly MusicAppId[];
}

/**
 * One bop's rows, in its object's own storage (`src/bop-object.ts`): each write is one transaction,
 * and gives back the real links that are new.
 *
 * The tables are made by the first write, so a visit to a made-up short link leaves no object behind.
 */
export class BopRows {
  constructor(private readonly ctx: DurableObjectState) {}

  read(): StoredBop | null {
    if (!this.hasTables()) return null;
    const [row] = this.ctx.storage.sql.exec<BopRow>("SELECT * FROM bop").toArray();
    if (row === undefined) return null;
    const links = this.ctx.storage.sql.exec<LinkRow>("SELECT music_app, track_id, url, match FROM link").toArray();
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
      links: links.map((link) => ({
        musicApp: link.music_app,
        trackId: link.track_id,
        url: link.url,
        match: link.match,
      })),
    };
  }

  /** The bop where it is sure to be kept: just written, or already read in the same call. */
  kept(): StoredBop {
    const bop = this.read();
    if (bop === null) throw new Error("The bop's object holds no bop");
    return bop;
  }

  /** A join keeps the bop's details: an ISRC is only filled in. */
  record(
    recording: Recording,
    links: readonly MusicAppLink[],
  ): { readonly joined: boolean; readonly madeReal: readonly LiveLink[] } {
    return this.ctx.storage.transactionSync(() => {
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
  }

  add(links: readonly MusicAppLink[]): LiveLink[] {
    return this.ctx.storage.transactionSync(() => this.addLinks(links));
  }

  /** What a look ended with. */
  finish(details: LookedDetails, links: readonly MusicAppLink[]): LiveLink[] {
    return this.ctx.storage.transactionSync(() => {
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
  }

  /** A queued finder's answer: with `checkedAtMost`, the check time is moved back to it at the latest. */
  addQueued(links: readonly MusicAppLink[], checkedAtMost: number | null): LiveLink[] {
    return this.ctx.storage.transactionSync(() => {
      if (checkedAtMost !== null)
        this.ctx.storage.sql.exec("UPDATE bop SET checked_at = MIN(checked_at, ?)", checkedAtMost);
      return this.addLinks(links);
    });
  }

  /** The finders among `plans` with a music app that has no real link. */
  wanted(plans: readonly QueuedPlan[]): string[] {
    const real = new Set(
      this.ctx.storage.sql
        .exec<{ readonly music_app: MusicAppId }>("SELECT music_app FROM link WHERE match != 'search'")
        .toArray()
        .map((row) => row.music_app),
    );
    return plans.filter((plan) => plan.musicApps.some((musicApp) => !real.has(musicApp))).map((plan) => plan.finder);
  }

  private hasTables(): boolean {
    return (
      this.ctx.storage.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'bop'").toArray().length >
      0
    );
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
        music_app   TEXT PRIMARY KEY,
        track_id    TEXT,
        url         TEXT NOT NULL,
        match       TEXT NOT NULL CHECK (match IN ('source', 'isrc', 'fuzzy', 'search'))
      ) WITHOUT ROWID;`);
  }

  /** A real link is never replaced; a stored search link is replaced by a real one. Returns the real links that are new. */
  private addLinks(links: readonly MusicAppLink[]): LiveLink[] {
    const madeReal: MusicAppLink[] = [];
    for (const link of links) {
      const written = this.ctx.storage.sql.exec(
        `INSERT INTO link (music_app, track_id, url, match) VALUES (?, ?, ?, ?)
         ON CONFLICT (music_app) DO UPDATE SET track_id = excluded.track_id, url = excluded.url, match = excluded.match
           WHERE link.match = 'search'`,
        link.musicApp,
        link.trackId,
        link.url,
        link.match,
      ).rowsWritten;
      if (written > 0) madeReal.push(link);
    }
    return liveLinks(madeReal);
  }
}

type BopRow = {
  readonly id: string;
  readonly isrc: string | null;
  readonly title: string;
  readonly artist: string;
  readonly album: string | null;
  readonly duration_ms: number | null;
  readonly artwork_url: string | null;
  readonly created_at: number;
  readonly checked_at: number;
};

type LinkRow = {
  readonly music_app: MusicAppId;
  readonly track_id: string | null;
  readonly url: string;
  readonly match: MatchKind;
};
