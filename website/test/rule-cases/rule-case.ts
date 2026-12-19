import { describe, expect, it } from "vitest";

export type DeepReadonly<T> = { readonly [K in keyof T]: DeepReadonly<T[K]> };

interface RuleFile<Case> {
  readonly rule: string;
  readonly cases: readonly Case[];
}

/** TypeScript types what a JSON module holds as mutable. */
export const ruleFile = <Case>(file: RuleFile<Case>): RuleFile<DeepReadonly<Case>> => file;

export const quoted = (value: unknown): string => JSON.stringify(value);

// `name` may stand nowhere else in its file: ../tools/scenarios.ts looks for it anywhere in the text, so another
// mention would pass for a test that is gone.
export function eachCase<Case extends { readonly builds: readonly string[] }>(
  name: string,
  { rule, cases: all }: RuleFile<Case>,
  says: (one: Case) => string,
  check: (one: Omit<Case, "builds">) => void,
): void {
  const cases = all.filter((one) => one.builds.includes("website"));
  describe(`${name}: ${rule}`, () => {
    it("has cases", () => {
      expect(cases.length).toBeGreaterThan(0);
    });
    it.each(cases.map((one) => [says(one), one] as const))("%s", (_, { builds: _builds, ...one }) => {
      check(one);
    });
  });
}

export function oneOf<Word extends string>(words: readonly Word[], said: string): Word {
  const known = words.find((word) => word === said);
  if (known === undefined) throw new Error(`no rule knows ${quoted(said)}`);
  return known;
}

export const REASON = "the reason";
