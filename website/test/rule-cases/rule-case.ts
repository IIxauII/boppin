import { describe, expect, it } from "vitest";

type DeepReadonly<T> = { readonly [K in keyof T]: DeepReadonly<T[K]> };

interface RuleFile<Case> {
  readonly rule: string;
  readonly cases: readonly Case[];
}

/** A rule's case file as `eachCase` takes it: TypeScript types what a JSON module holds as mutable. */
export const ruleFile = <Case>(file: RuleFile<Case>): RuleFile<DeepReadonly<Case>> => file;

export const quoted = (value: unknown): string => JSON.stringify(value);

// Each case names the builds that follow it: boppin.de runs only its own. `name` stands nowhere else in its
// file: ../tools/scenarios.ts looks for a scenario's words anywhere in it, so it would take others for a test that is gone.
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

/** A case's word as the rule's own: the JSON is typed as any text, so a word the rule doesn't know fails its case. */
export function oneOf<Word extends string>(words: readonly Word[], said: string): Word {
  const known = words.find((word) => word === said);
  if (known === undefined) throw new Error(`no rule knows ${quoted(said)}`);
  return known;
}

/** The cases' name for a refusal's own message, which the tests give as its text. */
export const REASON = "the reason";
