import { DurableObject } from "cloudflare:workers";
import { queuedIsrcSources } from "./isrc-sources";
import { AnsweredError, BudgetSpent, NotAnswered } from "./lib/errors";
import { TIMEOUT_MS } from "./lib/http";
import { describe, type Log } from "./lib/log";
import { lookParts, type LookBase, type LookParts } from "./look-parts";
import { queuedFinders, type QueuedFinder } from "./real-links";
import type { MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** `unasked`: no call was made, and none will be for this turn in the line. */
export type QueuedAnswer =
  | { readonly kind: "answered"; readonly links: readonly MusicAppLink[] }
  | { readonly kind: "failed"; readonly error: string }
  | { readonly kind: "unasked" };

/** `calls` counts the calls made to the route. */
export type WaitedAnswer = (
  | { readonly kind: "answered"; readonly isrcs: readonly string[] }
  | { readonly kind: "failed"; readonly error: string }
) & {
  readonly calls: number;
};

/** A route answers 503 when it is busy: a waited call is tried once more then, the gap later. */
const BUSY = 503;
const WAITED_TRIES = 2;
/** How often a waited call looks whether its turn has come, while another call is out. */
const TURN_CHECK_MS = 20;

/** No clock: a line's alarms run on the runtime's time, so its store must too. */
export interface LineBase extends Omit<LookBase, "now"> {
  /** Hands the request on in the turn it is called, with no await before it: the gap is stamped as soon as the call returns (`stampedFetcher`). */
  readonly fetcher: Fetcher;
}

interface Turn {
  readonly parts: LookParts;
  readonly fetcher: Fetcher;
  readonly log: Log;
}

function queuedFinder(parts: LookParts, name: string): QueuedFinder | undefined {
  return queuedFinders(parts.finders).find((finder) => finder.name === name);
}

export function lineOf(namespace: DurableObjectNamespace<Line>, finder: string): DurableObjectStub<Line> {
  return namespace.getByName(finder);
}

/**
 * One queued finder's line for all of boppin, in the object named after the finder: the bops
 * waiting for its call, sent no closer together and no more often a day than the finder's `queued`
 * block allows, each woken by the object's alarm. Nobody waits on it; in a spike the line just gets
 * longer. The call is made here, so it has a Durable Object's CPU allowance, and its answer goes
 * to the bop through the bop store.
 *
 * A bop stays in the line until its answer is stored, so one queued while its call is out isn't
 * called twice.
 *
 * A paste waiting for an ISRC source's call (`askFirst`) goes ahead of every waiting bop, since a
 * person waits for it, but no closer to the line's other calls than the route allows. Waited calls
 * are held in memory, not in a table: each has its caller waiting, so none outlives the object.
 */
export class Line extends DurableObject<Env> {
  private waitedTurns: Promise<unknown> = Promise.resolve();
  private waited = 0;

  /**
   * The runtime hands only `ctx` and `env`, so it builds a subclass that hands `base`: the Worker's
   * main module exports one over its isolate's parts (`src/isolate.ts`), the tests' main module one
   * over the tests' (`test/worker.ts`).
   */
  constructor(
    ctx: DurableObjectState,
    env: Env,
    private readonly base: () => LineBase,
  ) {
    super(ctx, env);
    // Each row names its finder: the object learns its own name only from the calls it gets.
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS waiting (bop_id TEXT PRIMARY KEY, finder TEXT NOT NULL, tries INTEGER NOT NULL, seq INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS answered (bop_id TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS spent (day INTEGER PRIMARY KEY, calls INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS clock (one INTEGER PRIMARY KEY CHECK (one = 1), next_call_at INTEGER NOT NULL);`);
  }

  /** False when the bop was answered a moment ago: no answer will come for this call. */
  async enqueue(finder: string, bopId: string): Promise<boolean> {
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    const askAgainAfterMs = queuedFinder(this.turn().parts, finder)?.queued.askAgainAfterMs;
    if (askAgainAfterMs !== undefined) {
      const answered = sql.exec<{ at: number }>("SELECT at FROM answered WHERE bop_id = ?", bopId).toArray()[0];
      if (answered !== undefined && now - answered.at < askAgainAfterMs) return false;
    }
    sql.exec(
      "INSERT INTO waiting (bop_id, finder, tries, seq) VALUES (?, ?, 0, (SELECT COALESCE(MAX(seq), 0) + 1 FROM waiting)) ON CONFLICT DO NOTHING",
      bopId,
      finder,
    );
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Math.max(now, this.nextCallAt()));
    return true;
  }

  /**
   * Never throws. `source` names a switched-on queued ISRC source whose line this is. No call is
   * made once it is `until`: the paste has stopped waiting, and a burst of pastes would otherwise
   * leave calls nobody waits for ahead of the next paste's.
   */
  async askFirst(source: string, details: TrackMeta, until: number): Promise<WaitedAnswer> {
    this.waited++;
    const turn = this.waitedTurns.then(() => this.waitedCall(source, details, until));
    this.waitedTurns = turn.catch(() => {});
    try {
      return await turn;
    } catch (error) {
      return { kind: "failed", error: describe(error), calls: 0 };
    } finally {
      this.waited--;
      if (this.waited === 0 && this.ctx.storage.sql.exec("SELECT 1 FROM waiting LIMIT 1").toArray().length > 0) {
        await this.ctx.storage.setAlarm(Math.max(Date.now(), this.nextCallAt()));
      }
    }
  }

  private async waitedCall(name: string, details: TrackMeta, until: number): Promise<WaitedAnswer> {
    const { parts, fetcher } = this.turn();
    const source = queuedIsrcSources(parts.isrcSources).find((candidate) => candidate.name === name);
    const route = source === undefined ? undefined : queuedFinder(parts, source.line);
    if (source === undefined || route === undefined)
      return { kind: "failed", error: `no line for the ISRC source ${name}`, calls: 0 };
    const { gapMs } = route.queued;
    for (let calls = 0; ;) {
      for (
        let wait = this.nextCallAt() - Date.now();
        wait > 0 && Date.now() < until;
        wait = this.nextCallAt() - Date.now()
      ) {
        await scheduler.wait(Math.min(wait, TURN_CHECK_MS));
      }
      const calledAt = Date.now();
      if (calledAt >= until) return { kind: "failed", error: "the paste stopped waiting", calls };
      if (!this.spend(route, calledAt))
        return { kind: "failed", error: `the day's budget of the ${route.name} line is spent`, calls };
      this.setNextCallAt(calledAt + TIMEOUT_MS + gapMs);
      calls++;
      const stamped = this.stampedFetcher(gapMs, fetcher);
      try {
        return { kind: "answered", isrcs: await source.inLine(details, stamped.fetcher), calls };
      } catch (error) {
        if (calls < WAITED_TRIES && error instanceof AnsweredError && error.status === BUSY) continue;
        return { kind: "failed", error: describe(error), calls };
      } finally {
        this.setNextCallAt(stamped.countFrom(calledAt) + gapMs);
      }
    }
  }

  override async alarm(): Promise<void> {
    const sql = this.ctx.storage.sql;
    const head = sql
      .exec<{ bop_id: string; finder: string; tries: number }>(
        "SELECT bop_id, finder, tries FROM waiting ORDER BY seq LIMIT 1",
      )
      .toArray()[0];
    if (head === undefined) return;
    // The last waited call sets the alarm again when it is done; this one is in case it never is.
    if (this.waited > 0) {
      await this.ctx.storage.setAlarm(Date.now() + TIMEOUT_MS);
      return;
    }
    const now = Date.now();
    // An enqueue can set the alarm while a call is out, so an alarm can run during another's call.
    if (now < this.nextCallAt()) {
      await this.ctx.storage.setAlarm(this.nextCallAt());
      return;
    }
    const turn = this.turn();
    const { parts, log } = turn;
    const finder = queuedFinder(parts, head.finder);
    if (finder === undefined) {
      // Its finder left the list since: the bop's wait runs out on its own.
      sql.exec("DELETE FROM waiting WHERE bop_id = ?", head.bop_id);
    } else {
      const { gapMs, askAgainAfterMs } = finder.queued;
      this.setNextCallAt(now + TIMEOUT_MS + gapMs);
      const tries = head.tries + 1;
      const { answer, countFrom } = await this.ask(finder, head.bop_id, turn);
      // A try that failed before its call still waits the gap: only a turn without a try is free.
      this.setNextCallAt(answer.kind === "unasked" && countFrom === null ? now : (countFrom ?? now) + gapMs);

      if (answer.kind === "failed" && tries < finder.queued.tries) {
        log({ event: "line_retry", finder: finder.name, id: head.bop_id, tries, error: answer.error });
        sql.exec(
          "UPDATE waiting SET tries = ?, seq = (SELECT MAX(seq) + 1 FROM waiting) WHERE bop_id = ?",
          tries,
          head.bop_id,
        );
      } else {
        if (answer.kind === "failed")
          log({ event: "line_failed", finder: finder.name, id: head.bop_id, tries, error: answer.error });
        let stored = true;
        try {
          await parts.store().recordQueued(head.bop_id, finder.name, answer);
        } catch (error) {
          stored = false;
          log({ event: "line_write_failed", finder: finder.name, id: head.bop_id, error: describe(error) });
        }
        this.ctx.storage.transactionSync(() => {
          sql.exec("DELETE FROM waiting WHERE bop_id = ?", head.bop_id);
          if (askAgainAfterMs === undefined) return;
          // An answer that wasn't stored is asked for again on the bop's next look.
          if (answer.kind === "answered" && stored)
            sql.exec(
              "INSERT INTO answered (bop_id, at) VALUES (?, ?) ON CONFLICT DO UPDATE SET at = excluded.at",
              head.bop_id,
              now,
            );
          sql.exec("DELETE FROM answered WHERE at < ?", now - askAgainAfterMs);
        });
      }
    }
    // An enqueue during the call may have set the alarm to the call's own hold.
    if (sql.exec("SELECT 1 FROM waiting LIMIT 1").toArray().length > 0)
      await this.ctx.storage.setAlarm(Math.max(Date.now(), this.nextCallAt()));
    else await this.ctx.storage.deleteAlarm();
  }

  /**
   * Never throws. `countFrom` is where the gap counts from (see `stampedFetcher`); null when the
   * finder wasn't called. An `ask` the music app refused as `BudgetSpent` is given back, and
   * `whenBudgetSpent` is asked in the same turn, since the music app won't take another call today either.
   */
  private async ask(
    finder: QueuedFinder,
    bopId: string,
    { parts, fetcher }: Turn,
  ): Promise<{ answer: QueuedAnswer; countFrom: number | null }> {
    let calledAt: number | null = null;
    let spentAt: number | null = null;
    const stamped = this.stampedFetcher(finder.queued.gapMs, fetcher);
    try {
      const details = await parts.store().queuedAsk(bopId, finder.name);
      if (details === null) return { answer: { kind: "unasked" }, countFrom: null };
      const secrets = parts.secretsFor(finder);
      const now = Date.now();
      if (this.spend(finder, now)) spentAt = now;
      if (spentAt !== null) {
        calledAt = Date.now();
        try {
          return {
            answer: { kind: "answered", links: await finder.ask(details, stamped.fetcher, secrets) },
            countFrom: stamped.countFrom(calledAt),
          };
        } catch (error) {
          if (!(error instanceof BudgetSpent)) throw error;
          this.giveBack(finder, spentAt);
          spentAt = null;
        }
      }
      if (finder.whenBudgetSpent === undefined)
        return { answer: { kind: "unasked" }, countFrom: stamped.countFrom(calledAt) };
      calledAt = Date.now();
      return {
        answer: { kind: "answered", links: await finder.whenBudgetSpent(details, stamped.fetcher, secrets) },
        countFrom: stamped.countFrom(calledAt),
      };
    } catch (error) {
      if (!(error instanceof NotAnswered))
        return { answer: { kind: "failed", error: describe(error) }, countFrom: stamped.countFrom(calledAt) };
      if (spentAt !== null) this.giveBack(finder, spentAt);
      return { answer: { kind: "unasked" }, countFrom: stamped.countFrom(calledAt) };
    }
  }

  /**
   * The gap counts from a turn's last request, not from when its call began: whatever a finder does
   * before its first request would otherwise come off the next turn's gap (#160). A turn's last
   * call that made no request counts from its start, so a fallback asked after a refused `ask`
   * still waits the gap. The stamp is taken after `fetch` has the request: where the clock moves
   * during code, as in the tests' runtime, a stamp taken before could fall short of the request's
   * own time. The hold moves with each request, so a finder's second request can't outlast it.
   */
  private stampedFetcher(
    gapMs: number,
    fetcher: Fetcher,
  ): { readonly fetcher: Fetcher; readonly countFrom: <T extends number | null>(calledAt: T) => number | T } {
    let lastAt: number | null = null;
    return {
      fetcher: (url, init) => {
        const response = fetcher(url, init);
        lastAt = Date.now();
        this.setNextCallAt(lastAt + TIMEOUT_MS + gapMs);
        return response;
      },
      countFrom: <T extends number | null>(calledAt: T) =>
        lastAt === null || calledAt === null ? (lastAt ?? calledAt) : Math.max(lastAt, calledAt),
    };
  }

  /**
   * Spent before the call, so a call that fails counts too; one refused as `NotAnswered` is given
   * back. False when the day's budget is used up.
   */
  private spend(finder: QueuedFinder, now: number): boolean {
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

  private giveBack(finder: QueuedFinder, spentAt: number): void {
    if (finder.queued.perDay === undefined) return;
    this.ctx.storage.sql.exec(
      "UPDATE spent SET calls = calls - 1 WHERE day = ? AND calls > 0",
      Math.floor(spentAt / DAY_MS),
    );
  }

  /** Built anew each turn: the object outlives a test, and the tests add finders and set secrets between turns. */
  private turn(): Turn {
    const { fetcher, ...base } = this.base();
    return { parts: lookParts(this.env, { ...base, now: Date.now }), fetcher, log: base.log };
  }

  private nextCallAt(): number {
    return (
      this.ctx.storage.sql.exec<{ next_call_at: number }>("SELECT next_call_at FROM clock").toArray()[0]
        ?.next_call_at ?? 0
    );
  }

  private setNextCallAt(at: number): void {
    this.ctx.storage.sql.exec(
      "INSERT INTO clock (one, next_call_at) VALUES (1, ?) ON CONFLICT DO UPDATE SET next_call_at = excluded.next_call_at",
      at,
    );
  }
}
