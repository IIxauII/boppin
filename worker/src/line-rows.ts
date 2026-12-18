import type { QueuedFinder } from "./real-links";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface Waiting {
  readonly bopId: string;
  readonly finder: string;
  /** The calls made for it so far. */
  readonly tries: number;
}

/** One line's rows, in its object's own storage (`src/line.ts`): who waits, who was answered, the day's calls and the gap. */
export class LineRows {
  constructor(private readonly ctx: DurableObjectState) {
    // Each row names its finder: the object learns its own name only from the calls it gets.
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS waiting (bop_id TEXT PRIMARY KEY, finder TEXT NOT NULL, tries INTEGER NOT NULL, seq INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS answered (bop_id TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS spent (day INTEGER PRIMARY KEY, calls INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS clock (one INTEGER PRIMARY KEY CHECK (one = 1), next_call_at INTEGER NOT NULL);`);
  }

  /** At the end of the line, unless the bop already waits. */
  add(finder: string, bopId: string): void {
    this.ctx.storage.sql.exec(
      "INSERT INTO waiting (bop_id, finder, tries, seq) VALUES (?, ?, 0, (SELECT COALESCE(MAX(seq), 0) + 1 FROM waiting)) ON CONFLICT DO NOTHING",
      bopId,
      finder,
    );
  }

  first(): Waiting | null {
    const [row] = this.ctx.storage.sql
      .exec<{ bop_id: string; finder: string; tries: number }>(
        "SELECT bop_id, finder, tries FROM waiting ORDER BY seq LIMIT 1",
      )
      .toArray();
    return row === undefined ? null : { bopId: row.bop_id, finder: row.finder, tries: row.tries };
  }

  anyWaiting(): boolean {
    return this.ctx.storage.sql.exec("SELECT 1 FROM waiting LIMIT 1").toArray().length > 0;
  }

  backToTheEnd(bopId: string, tries: number): void {
    this.ctx.storage.sql.exec(
      "UPDATE waiting SET tries = ?, seq = (SELECT MAX(seq) + 1 FROM waiting) WHERE bop_id = ?",
      tries,
      bopId,
    );
  }

  remove(bopId: string): void {
    this.ctx.storage.sql.exec("DELETE FROM waiting WHERE bop_id = ?", bopId);
  }

  /** Takes the bop out of the line, and keeps when it was answered, if it was, for `askAgainAfterMs`. */
  removeAnswered(bopId: string, answered: boolean, now: number, askAgainAfterMs: number): void {
    const sql = this.ctx.storage.sql;
    this.ctx.storage.transactionSync(() => {
      this.remove(bopId);
      if (answered)
        sql.exec(
          "INSERT INTO answered (bop_id, at) VALUES (?, ?) ON CONFLICT DO UPDATE SET at = excluded.at",
          bopId,
          now,
        );
      sql.exec("DELETE FROM answered WHERE at < ?", now - askAgainAfterMs);
    });
  }

  answeredAt(bopId: string): number | null {
    return (
      this.ctx.storage.sql.exec<{ at: number }>("SELECT at FROM answered WHERE bop_id = ?", bopId).toArray()[0]?.at ??
      null
    );
  }

  /**
   * Spent before the call, so a call that fails counts too; one refused as `NotAnswered` is given
   * back. False when the day's budget is used up.
   */
  spend(finder: QueuedFinder, now: number): boolean {
    const { perDay } = finder.queued;
    if (perDay === undefined) return true;
    const sql = this.ctx.storage.sql;
    const day = Math.floor(now / DAY_MS);
    const calls = sql.exec<{ calls: number }>("SELECT calls FROM spent WHERE day = ?", day).toArray()[0]?.calls ?? 0;
    if (calls >= perDay) return false;
    sql.exec("INSERT INTO spent (day, calls) VALUES (?, 1) ON CONFLICT DO UPDATE SET calls = calls + 1", day);
    sql.exec("DELETE FROM spent WHERE day < ?", day);
    return true;
  }

  giveBack(finder: QueuedFinder, spentAt: number): void {
    if (finder.queued.perDay === undefined) return;
    this.ctx.storage.sql.exec(
      "UPDATE spent SET calls = calls - 1 WHERE day = ? AND calls > 0",
      Math.floor(spentAt / DAY_MS),
    );
  }

  nextCallAt(): number {
    return (
      this.ctx.storage.sql.exec<{ next_call_at: number }>("SELECT next_call_at FROM clock").toArray()[0]
        ?.next_call_at ?? 0
    );
  }

  setNextCallAt(at: number): void {
    this.ctx.storage.sql.exec(
      "INSERT INTO clock (one, next_call_at) VALUES (1, ?) ON CONFLICT DO UPDATE SET next_call_at = excluded.next_call_at",
      at,
    );
  }
}
