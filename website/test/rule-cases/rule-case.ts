import { describe, expect, it } from "vitest";

export const quoted = (value: unknown): string => JSON.stringify(value);

// Each case names the builds that follow it: boppin.de runs only its own. `name` stands nowhere else in its
// file: ../tools/scenarios.ts looks for a scenario's words anywhere in it, so it would take others for a test that is gone.
export function eachCase<Case extends { builds: string[] }>(
  name: string,
  { rule, cases: all }: { rule: string; cases: Case[] },
  says: (one: Case) => string,
  check: (one: Omit<Case, "builds">) => void,
): void {
  const cases = all.filter(({ builds }) => builds.includes("website"));
  describe(`${name}: ${rule}`, () => {
    it("has cases", () => {
      expect(cases.length).toBeGreaterThan(0);
    });
    it.each(cases.map((one) => [says(one), one] as const))("%s", (_, { builds: _builds, ...one }) => {
      check(one);
    });
  });
}

/** A case's word as the rule's own: the JSON is typed as any text, so a word the rule doesn't know fails its case. */
export function oneOf<Word extends string>(words: readonly Word[], said: string): Word {
  const known = words.find((word) => word === said);
  if (known === undefined) throw new Error(`no rule knows ${quoted(said)}`);
  return known;
}

/** The cases' name for a refusal's own message, which the tests give as its text. */
export const REASON = "the reason";
