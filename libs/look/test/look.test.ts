import { describe, expect, it } from "vitest";
import { COLOURS, EMPTY_SLEEVE, MEASURES, RECORD, ROLES, TIMES } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import { contrast, over, type Value } from "../src/values.ts";

describe("the artist on the highlighted Suggestion", () => {
  // The row is fillStrong over the page; the grain under it is left out, as a contrast check leaves it out.
  for (const mode of ["light", "dark"] as const) {
    it(`reads at 4.5:1 or more in ${mode}`, () => {
      const row = over(COLOURS.fillStrong[mode], COLOURS.bg[mode]);
      expect(contrast(COLOURS.muted[mode], row)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("read at 4.27:1 in light with the old #6e6e6e, as measured", () => {
    const row = over(COLOURS.fillStrong.light, COLOURS.bg.light);
    expect(contrast({ r: 110, g: 110, b: 110, a: 1 }, row)).toBeCloseTo(4.27, 1);
  });
});

it("gives every value that differs on purpose a why and a number for each boppin app", () => {
  for (const [name, value] of Object.entries({ ...MEASURES, ...TIMES, ...RULES, ...RECORD.values, ...EMPTY_SLEEVE }) as [string, Value][]) {
    if (typeof value.value === "number") continue;
    expect(value.value.why, name).not.toBe("");
    expect(typeof value.value.ios, name).toBe("number");
    expect(typeof value.value.android, name).toBe("number");
  }
});

it("names a colour for every role", () => {
  for (const role of Object.values(ROLES)) {
    expect(Object.keys(COLOURS)).toContain(role.light);
    expect(Object.keys(COLOURS)).toContain(role.dark);
  }
});

// Swift's and Kotlin's keywords that could pass for a value's name.
const KEYWORDS = ["as", "break", "case", "class", "default", "do", "else", "for", "fun", "if", "in", "is", "object", "operator", "return", "self", "super", "switch", "throw", "try", "type", "typealias", "val", "var", "when", "while"];

it("names nothing as Swift or Kotlin can't", () => {
  const names = Object.keys({ ...COLOURS, ...ROLES, ...MEASURES, ...TIMES, ...RULES, ...RECORD.values, ...EMPTY_SLEEVE });
  for (const name of names) {
    expect(name).toMatch(/^[a-z][A-Za-z0-9]*$/);
    expect(KEYWORDS).not.toContain(name);
  }
  expect(new Set(Object.keys({ ...COLOURS, ...ROLES })).size).toBe(Object.keys(COLOURS).length + Object.keys(ROLES).length);
});

it("draws the empty sleeve's record at 84% of the sleeve's side, its label at 60% and its spindle at 5.2%", () => {
  expect([EMPTY_SLEEVE.record.value, EMPTY_SLEEVE.label.value, EMPTY_SLEEVE.spindle.value]).toEqual([0.84, 0.6, 0.052]);
});
