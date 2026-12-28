import { DurableObject } from "cloudflare:workers";
import { queuedIsrcSources, type QueuedIsrcSource } from "../isrc-sources/isrc-sources";
import { AnsweredError, BudgetSpent, NotAnswered } from "../http/errors";
import { TIMEOUT_MS } from "../http/http";
import { describe } from "../lib/log";
import { LineRows, type Waiting } from "./line-rows";
import type { LineParts, LineTurn, QueuedAnswer, WaitedAnswer } from "./line-types";
import { queuedFinders } from "../finders/real-links";
import type { QueuedFinder } from "../music-apps/finder-types";
import type { Fetcher, TrackMeta } from "../lib/types";

export type { LineParts, LineStore, LineTurn, QueuedAnswer, WaitedAnswer } from "./line-types";

const BUSY = 503;
const WAITED_TRIES = 2;
/** Short, since the next turn moves closer once the call that is out is answered. */
const TURN_CHECK_MS = 20;
export const MAX_WAITED_IN_A_ROW = 5;
export const BUDGET_COOLDOWN_MS = 10 * 60_000;

function queuedFinder(parts: LineParts, name: string): QueuedFinder | undefined {
  return queuedFinders(parts.finders).find((finder) => finder.name === name);
}

export function lineOf(namespace: DurableObjectNamespace<Line>, finder: string): DurableObjectStub<Line> {
  return namespace.getByName(finder);
}

/** The finder's call is made in the object itself, so it has a Durable Object's CPU allowance. */
export class Line extends DurableObject<Env> {
  private readonly rows: LineRows;
  /** In memory, not in a table: each waited call has its caller waiting, so none outlives the object. */
  private waitedTurns: Promise<unknown> = Promise.resolve();
  private waited = 0;
  private waitedInARow = 0;

  /**
   * The runtime hands only `ctx` and `env`, so it builds a subclass that hands `turn`. Called anew each turn: the
   * object outlives a test, and the tests add finders and set secrets between turns.
   */
  constructor(
    ctx: DurableObjectState,
    env: Env,
    private readonly turn: () => LineTurn,
  ) {
    super(ctx, env);
    this.rows = new LineRows(ctx);
  }

  async enqueue(finder: string, bopId: string): Promise<boolean> {
    const { parts, log } = this.turn();
    const askAgainAfterMs = queuedFinder(parts, finder)?.queued.askAgainAfterMs;
    if (askAgainAfterMs !== undefined) {
      const answeredAt = this.rows.answeredAt(bopId);
      if (answeredAt !== null && Date.now() - answeredAt < askAgainAfterMs) return false;
    }
    if (!this.rows.add(finder, bopId)) {
      log({ event: "line_full", finder, id: bopId });
      return false;
    }
    if ((await this.ctx.storage.getAlarm()) === null) await this.wakeForNextCall();
    return true;
  }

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
    if (Date.now() < until && this.waitedInARow >= MAX_WAITED_IN_A_ROW && this.rows.anyWaiting())
      await this.yieldToWaiting();
    const answer = await this.runWaited(source, route, { details, until, fetcher });
    if (answer.calls > 0) this.waitedInARow = this.rows.anyWaiting() ? this.waitedInARow + 1 : 0;
    return answer;
  }

  private async waitForGap(keepWaiting: () => boolean): Promise<void> {
    for (
      let wait = this.rows.nextCallAt() - Date.now();
      wait > 0 && keepWaiting();
      wait = this.rows.nextCallAt() - Date.now()
    ) {
      await scheduler.wait(Math.min(wait, TURN_CHECK_MS));
    }
  }

  private async runWaited(
    source: QueuedIsrcSource,
    route: QueuedFinder,
    { details, until, fetcher }: { readonly details: TrackMeta; readonly until: number; readonly fetcher: Fetcher },
  ): Promise<WaitedAnswer> {
    const { gapMs } = route.queued;
    for (let calls = 0; ;) {
      await this.waitForGap(() => Date.now() < until);
      const calledAt = Date.now();
      // A burst of pastes would otherwise leave calls nobody waits for ahead of the next paste's.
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
    if (!this.rows.anyWaiting()) {
      this.waitedInARow = 0;
      return;
    }
    // The last waited call sets the alarm again when it is done; this one is in case it never is.
    if (this.waited > 0 && this.waitedInARow < MAX_WAITED_IN_A_ROW)
      return this.ctx.storage.setAlarm(Date.now() + TIMEOUT_MS);
    // An enqueue can set the alarm while a call is out, so an alarm can run during another's call.
    if (Date.now() < this.rows.nextCallAt()) return this.ctx.storage.setAlarm(this.rows.nextCallAt());
    await this.serveHead();
  }

  private async yieldToWaiting(): Promise<void> {
    await this.waitForGap(() => this.waitedInARow >= MAX_WAITED_IN_A_ROW && this.rows.anyWaiting());
    if (this.waitedInARow >= MAX_WAITED_IN_A_ROW && this.rows.anyWaiting()) await this.serveHead();
  }

  private async serveHead(): Promise<void> {
    const head = this.rows.first();
    this.waitedInARow = 0;
    if (head === null) return this.ctx.storage.deleteAlarm();
    const turn = this.turn();
    const finder = queuedFinder(turn.parts, head.finder);
    // Its finder left the list since: the bop's wait runs out on its own.
    if (finder === undefined) this.rows.remove(head.bopId);
    else await this.takeTurn(finder, head, turn);
    // An enqueue during the call may have set the alarm to the call's own hold.
    await (this.rows.anyWaiting() ? this.wakeForNextCall() : this.ctx.storage.deleteAlarm());
  }

  private async wakeForNextCall(): Promise<void> {
    await this.ctx.storage.setAlarm(Math.max(Date.now(), this.rows.nextCallAt()));
  }

  private async takeTurn(finder: QueuedFinder, head: Waiting, turn: LineTurn): Promise<void> {
    const { gapMs } = finder.queued;
    const now = Date.now();
    this.rows.setNextCallAt(now + TIMEOUT_MS + gapMs);
    const tries = head.tries + 1;
    // The bop stays in the line until its answer is stored, so one queued while its call is out isn't called twice.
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

  private async handOver(
    finder: QueuedFinder,
    bopId: string,
    answer: QueuedAnswer,
    { turn, now }: { readonly turn: LineTurn; readonly now: number },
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
    else this.rows.removeAnswered(bopId, answer.kind === "answered" && stored, now, askAgainAfterMs);
  }

  private async ask(
    finder: QueuedFinder,
    bopId: string,
    { parts, fetcher, budgetCooldownMs = BUDGET_COOLDOWN_MS }: LineTurn,
  ): Promise<{ answer: QueuedAnswer; countFrom: number | null }> {
    let calledAt: number | null = null;
    let spentAt: number | null = null;
    const stamped = this.stampedFetcher(finder.queued.gapMs, fetcher);
    try {
      const details = await parts.store().queuedAsk(bopId, finder.name);
      if (details === null) return { answer: { kind: "unasked" }, countFrom: null };
      const secrets = parts.secretsFor(finder);
      const now = Date.now();
      if (now >= this.rows.budgetCooldownUntil() && this.rows.spend(finder, now)) spentAt = now;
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
          this.rows.setBudgetCooldownUntil(Date.now() + budgetCooldownMs);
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
   * The gap counts from a turn's last request, not from when its call began: whatever a finder does before its first
   * request would otherwise come off the next turn's gap.
   */
  private stampedFetcher(
    gapMs: number,
    fetcher: Fetcher,
  ): { readonly fetcher: Fetcher; readonly countFrom: <T extends number | null>(calledAt: T) => number | T } {
    let lastAt: number | null = null;
    return {
      fetcher: (url, init) => {
        const response = fetcher(url, init);
        // After the call: where the clock moves during code, as in the tests' runtime, a stamp taken before it could
        // fall short of the request's own time.
        lastAt = Date.now();
        this.rows.setNextCallAt(lastAt + TIMEOUT_MS + gapMs);
        return response;
      },
      // A call that made no request counts from its start, so a fallback after a refused `ask` still waits the gap.
      countFrom: <T extends number | null>(calledAt: T) =>
        lastAt === null || calledAt === null ? (lastAt ?? calledAt) : Math.max(lastAt, calledAt),
    };
  }
}
