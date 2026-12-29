import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { BudgetSpent, NotAnswered } from "../../src/http/errors";
import { BUDGET_COOLDOWN_MS, lineOf } from "../../src/lines/line";
import { resetBops, storedMatches } from "../bops";
import { inTurn } from "../helpers";
import { addQueuedFinder, linesDrained } from "../lines";
import { enqueue, RICK, OTHER, THIRD, youtube, seed } from "./line-setup";

beforeEach(resetBops);

describe("a line whose finder's music app refuses a call for a reason that isn't the song's", () => {
  it("doesn't count it against the budget, and asks again on the bop's next look", async () => {
    const fake = addQueuedFinder("refused", {
      queued: { askAgainAfterMs: 60_000, perDay: 1 },
      answer: inTurn(
        () => {
          throw new NotAnswered("quota spent");
        },
        () => [youtube("searched")],
      ),
    });
    const { id } = await seed();
    await enqueue(id, "refused");
    await linesDrained();
    expect(await storedMatches(id)).toEqual({ spotify: "source" });

    expect(await enqueue(id, "refused")).toBe(true);
    await linesDrained();
    expect(fake.asked).toHaveLength(2);
    expect(await storedMatches(id)).toEqual({ spotify: "source", youtube: "fuzzy" });
  });
});

describe("a line with a day's budget", () => {
  it("makes no more calls in a day than the budget, and asks the finder's fallback after them", async () => {
    const fake = addQueuedFinder("budgeted", {
      queued: { perDay: 2 },
      answer: () => [youtube("searched")],
      fallback: () => [youtube("fellBack")],
    });
    const bops = [await seed(RICK), await seed(OTHER), await seed(THIRD)];
    for (const bop of bops) await enqueue(bop.id, "budgeted");
    await linesDrained();

    expect(fake.asked.map((details) => details.isrc)).toEqual(["GBARL0600786", "USQX91300809"]);
    expect(fake.askedOverBudget.map((details) => details.isrc)).toEqual(["NOAAA8500001"]);
    const links = await Promise.all(
      bops.map(
        async (bop) =>
          (await env.BOPS.getByName(bop.id).read())!.links.find((link) => link.musicApp === "youtube")?.trackId,
      ),
    );
    expect(links).toEqual(["searched", "searched", "fellBack"]);
  });

  it("makes no call at all once the budget is spent, for a finder with no fallback", async () => {
    const fake = addQueuedFinder("budgeted", { queued: { perDay: 1 }, answer: () => [youtube("searched")] });
    const [first, second] = [await seed(RICK), await seed(OTHER)];
    await enqueue(first.id, "budgeted");
    await enqueue(second.id, "budgeted");
    await linesDrained();

    expect(fake.asked).toHaveLength(1);
    expect(await storedMatches(first.id)).toEqual({ spotify: "source", youtube: "fuzzy" });
    expect(await storedMatches(second.id)).toEqual({ spotify: "source" });
  });

  it("counts every try against the budget", async () => {
    let calls = 0;
    addQueuedFinder("budgeted", {
      queued: { perDay: 2, tries: 3 },
      answer: () => {
        calls++;
        throw new Error("down");
      },
    });
    const { id } = await seed();
    await enqueue(id, "budgeted");
    await linesDrained();
    expect(calls).toBe(2);
  });
});

function cooldownState(name: string): Promise<{ readonly spent: number; readonly until: number }> {
  return runInDurableObject(lineOf(env.LINES, name), (_, doState) => ({
    spent: doState.storage.sql.exec<{ readonly calls: number }>("SELECT calls FROM spent").toArray()[0]?.calls ?? 0,
    until: doState.storage.sql.exec<{ readonly until: number }>("SELECT until FROM cooldown").toArray()[0]?.until ?? 0,
  }));
}

describe("a line whose finder throws BudgetSpent with a fallback", () => {
  it("skips ask and invokes whenBudgetSpent directly during cooldown, then resumes ask once cooldown expires", async () => {
    const fake = addQueuedFinder("cooled", {
      queued: { perDay: 5 },
      answer: inTurn(
        () => {
          throw new BudgetSpent("quotaExceeded");
        },
        () => [youtube("searched")],
      ),
      fallback: () => [youtube("fellBack")],
    });
    const [first, second, third] = [await seed(RICK), await seed(OTHER), await seed(THIRD)];
    const before = Date.now();
    await enqueue(first.id, "cooled");
    await enqueue(second.id, "cooled");
    await linesDrained();

    expect(fake.asked.map((details) => details.isrc)).toEqual([RICK.isrc]);
    expect(fake.askedOverBudget.map((details) => details.isrc)).toEqual([RICK.isrc, OTHER.isrc]);
    const state = await cooldownState("cooled");
    expect(state.spent).toBe(0);
    expect(state.until).toBeGreaterThanOrEqual(before + BUDGET_COOLDOWN_MS);

    await runInDurableObject(lineOf(env.LINES, "cooled"), (_, doState) =>
      doState.storage.sql.exec("UPDATE cooldown SET until = ?", Date.now() - 1),
    );
    await enqueue(third.id, "cooled");
    await linesDrained();

    expect(fake.asked.map((details) => details.isrc)).toEqual([RICK.isrc, THIRD.isrc]);
    expect(fake.askedOverBudget.map((details) => details.isrc)).toEqual([RICK.isrc, OTHER.isrc]);
    const thirdLink = (await env.BOPS.getByName(third.id).read())!.links.find((link) => link.musicApp === "youtube");
    expect(thirdLink?.trackId).toBe("searched");
  });
});

describe("a line whose finder throws BudgetSpent without a fallback", () => {
  it("skips ask without spending budget during cooldown when the finder has no fallback", async () => {
    const fake = addQueuedFinder("cooled-no-fallback", {
      queued: { perDay: 5 },
      answer: () => {
        throw new BudgetSpent("quotaExceeded");
      },
    });
    const [first, second] = [await seed(RICK), await seed(OTHER)];
    await enqueue(first.id, "cooled-no-fallback");
    await enqueue(second.id, "cooled-no-fallback");
    await linesDrained();

    expect(fake.asked.map((details) => details.isrc)).toEqual([RICK.isrc]);
    expect(await storedMatches(first.id)).toEqual({ spotify: "source" });
    expect(await storedMatches(second.id)).toEqual({ spotify: "source" });
  });
});
