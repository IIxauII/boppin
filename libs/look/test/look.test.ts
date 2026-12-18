import { describe, expect, it } from "vitest";
import { COLOURS, CURVES, EMPTY_SLEEVE, GRAIN, MEASURES, RECORD, ROLES, TIMES } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import { contrast, over, type Value } from "../src/values.ts";

const VALUES: ReadonlyArray<readonly [name: string, value: Value]> = [
  MEASURES,
  TIMES,
  RULES,
  RECORD.values,
  EMPTY_SLEEVE,
  GRAIN.values,
].flatMap((values: Readonly<Record<string, Value>>) => Object.entries(values));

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

const DIFFERING = VALUES.flatMap(([name, { value }]) => (typeof value === "number" ? [] : [{ name, value }]));

it("gives every value that differs on purpose a why and a number for each boppin app", () => {
  for (const { name, value } of DIFFERING) {
    expect(value.why, name).not.toBe("");
    expect(typeof value.ios, name).toBe("number");
    expect(typeof value.android, name).toBe("number");
  }
});

it("names a colour for every role", () => {
  for (const role of Object.values(ROLES)) {
    expect(Object.keys(COLOURS)).toContain(role.light);
    expect(Object.keys(COLOURS)).toContain(role.dark);
  }
});

// The words Swift and Kotlin reserve everywhere that start with a small letter, as a value's name does.
const SWIFT =
  "as associatedtype await break case catch class continue default defer deinit do else enum extension fallthrough false fileprivate for func guard if import in init inout internal is let nil open operator precedencegroup private protocol public repeat rethrows return self static struct subscript super switch throw throws true try typealias var where while";
const KOTLIN =
  "as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while";
const KEYWORDS = [...SWIFT.split(" "), ...KOTLIN.split(" ")];

it("names nothing as Swift or Kotlin can't", () => {
  for (const name of [...Object.keys({ ...COLOURS, ...ROLES, ...CURVES }), ...VALUES.map(([valueName]) => valueName)]) {
    expect(name).toMatch(/^[a-z][A-Za-z0-9]*$/u);
    expect(KEYWORDS).not.toContain(name);
  }
  expect(new Set(Object.keys({ ...COLOURS, ...ROLES })).size).toBe(
    Object.keys(COLOURS).length + Object.keys(ROLES).length,
  );
});
