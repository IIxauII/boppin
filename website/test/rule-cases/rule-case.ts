import { describe, expect, it } from "vitest";

export interface Rule<Case> {
  rule: string;
  cases: (Case & { builds: string[] })[];
}

export const quoted = (value: unknown): string => JSON.stringify(value);

// Each case names the builds that follow it: boppin.de runs only its own. `name` stands nowhere else in its
// file: ../tools/scenarios.ts looks for a scenario's words anywhere in it, so it would take others for a test that is gone.
export function eachCase<Case>(
  name: string,
  { rule, cases: all }: Rule<Case>,
  says: (one: Case) => string,
  check: (one: Case) => void,
): void {
  const cases = all.filter(({ builds }) => builds.includes("website"));
  describe(`${name}: ${rule}`, () => {
    it("has cases", () => {
      expect(cases.length).toBeGreaterThan(0);
    });
    it.each(cases.map((one) => [says(one), one] as const))("%s", (_, one) => {
      check(Object.fromEntries(Object.entries(one).filter(([key]) => key !== "builds")) as Case);
    });
  });
}

// The cases name what the box holds and what a wait asks for, and those words are the texts here.
export const REASON = "the reason";
