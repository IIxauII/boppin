import { DurableObject } from "cloudflare:workers";
import { queuedIsrcSources } from "./isrc-sources";
import { AnsweredError, BudgetSpent, NotAnswered } from "./lib/errors";
import { TIMEOUT_MS } from "./lib/http";
import { describe, type Log } from "./lib/log";
import { lookParts, type LookBase, type LookParts } from "./look-parts";
import { LineRows, type Waiting } from "./line-rows";
import { queuedFinders, type QueuedFinder } from "./real-links";
import type { MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "./types";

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
  private readonly rows: LineRows;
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
    this.rows = new LineRows(ctx);
  }

  /** False when the bop was answered a moment ago: no answer will come for this call. */
  async enqueue(finder: string, bopId: string): Promise<boolean> {
    const askAgainAfterMs = queuedFinder(this.turn().parts, finder)?.queued.askAgainAfterMs;
    if (askAgainAfterMs !== undefined) {
      const answeredAt = this.rows.answeredAt(bopId);
      if (answeredAt !== null && Date.now() - answeredAt < askAgainAfterMs) return false;
    }
    this.rows.add(finder, bopId);
    if ((await this.ctx.storage.getAlarm()) === null) await this.wakeForNextCall();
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
      if (this.waited === 0 && this.rows.anyWaiting()) await this.wakeForNextCall();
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
        let wait = this.rows.nextCallAt() - Date.now();
        wait > 0 && Date.now() < until;
        wait = this.rows.nextCallAt() - Date.now()
      ) {
        await scheduler.wait(Math.min(wait, TURN_CHECK_MS));
      }
      const calledAt = Date.now();
      if (calledAt >= until) return { kind: "failed", error: "the paste stopped waiting", calls };
      if (!this.rows.spend(route, calledAt))
        return { kind: "failed", error: `the day's budget of the ${route.name} line is spent`, calls };
      this.rows.setNextCallAt(calledAt + TIMEOUT_MS + gapMs);
      calls++;
      const stamped = this.stampedFetcher(gapMs, fetcher);
      try {
        return { kind: "answered", isrcs: await source.inLine(details, stamped.fetcher), calls };
      } catch (error) {
        if (calls < WAITED_TRIES && error instanceof AnsweredError && error.status === BUSY) continue;
        return { kind: "failed", error: describe(error), calls };
      } finally {
        this.rows.setNextCallAt(stamped.countFrom(calledAt) + gapMs);
      }
    }
  }

  override async alarm(): Promise<void> {
    const head = this.rows.first();
    if (head === null) return;
    // The last waited call sets the alarm again when it is done; this one is in case it never is.
    if (this.waited > 0) {
      await this.ctx.storage.setAlarm(Date.now() + TIMEOUT_MS);
      return;
    }
    // An enqueue can set the alarm while a call is out, so an alarm can run during another's call.
    if (Date.now() < this.rows.nextCallAt()) {
      await this.ctx.storage.setAlarm(this.rows.nextCallAt());
      return;
    }
    const turn = this.turn();
    const finder = queuedFinder(turn.parts, head.finder);
    // Its finder left the list since: the bop's wait runs out on its own.
    if (finder === undefined) this.rows.remove(head.bopId);
    else await this.takeTurn(finder, head, turn);
    // An enqueue during the call may have set the alarm to the call's own hold.
    if (this.rows.anyWaiting()) await this.wakeForNextCall();
    else await this.ctx.storage.deleteAlarm();
  }

  private async wakeForNextCall(): Promise<void> {
    await this.ctx.storage.setAlarm(Math.max(Date.now(), this.rows.nextCallAt()));
  }

  private async takeTurn(finder: QueuedFinder, head: Waiting, turn: Turn): Promise<void> {
    const { gapMs } = finder.queued;
    const now = Date.now();
    this.rows.setNextCallAt(now + TIMEOUT_MS + gapMs);
    const tries = head.tries + 1;
    const { answer, countFrom } = await this.ask(finder, head.bopId, turn);
    // A try that failed before its call still waits the gap: only a turn without a try is free.
    this.rows.setNextCallAt(answer.kind === "unasked" && countFrom === null ? now : (countFrom ?? now) + gapMs);

    if (answer.kind === "failed") {
      const last = tries >= finder.queued.tries;
      turn.log({
        event: last ? "line_failed" : "line_retry",
        finder: finder.name,
        id: head.bopId,
        tries,
        error: answer.error,
      });
      if (!last) {
        this.rows.backToTheEnd(head.bopId, tries);
        return;
      }
    }
    await this.handOver(finder, head.bopId, answer, { turn, now });
  }

  /** Hands the answer to the bop store and takes the bop out of the line, stored or not. */
  private async handOver(
    finder: QueuedFinder,
    bopId: string,
    answer: QueuedAnswer,
    { turn, now }: { readonly turn: Turn; readonly now: number },
  ): Promise<void> {
    let stored = true;
    try {
      await turn.parts.store().recordQueued(bopId, finder.name, answer);
    } catch (error) {
      stored = false;
      turn.log({ event: "line_write_failed", finder: finder.name, id: bopId, error: describe(error) });
    }
    const { askAgainAfterMs } = finder.queued;
    if (askAgainAfterMs === undefined) this.rows.remove(bopId);
    // An answer that wasn't stored is asked for again on the bop's next look.
    else this.rows.removeAnswered(bopId, answer.kind === "answered" && stored, now, askAgainAfterMs);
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
      if (this.rows.spend(finder, now)) spentAt = now;
      if (spentAt !== null) {
        calledAt = Date.now();
        try {
          return {
            answer: { kind: "answered", links: await finder.ask(details, stamped.fetcher, secrets) },
            countFrom: stamped.countFrom(calledAt),
          };
        } catch (error) {
          if (!(error instanceof BudgetSpent)) throw error;
          this.rows.giveBack(finder, spentAt);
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
      if (spentAt !== null) this.rows.giveBack(finder, spentAt);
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
        this.rows.setNextCallAt(lastAt + TIMEOUT_MS + gapMs);
        return response;
      },
      countFrom: <T extends number | null>(calledAt: T) =>
        lastAt === null || calledAt === null ? (lastAt ?? calledAt) : Math.max(lastAt, calledAt),
    };
  }

  /** Built anew each turn: the object outlives a test, and the tests add finders and set secrets between turns. */
  private turn(): Turn {
    const { fetcher, ...base } = this.base();
    return { parts: lookParts(this.env, { ...base, now: Date.now }), fetcher, log: base.log };
  }
}
