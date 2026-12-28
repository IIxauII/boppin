import { describe, expect, it } from "vitest";
import { anyCase, asIsrc, LINK_PATTERN, parseLink } from "../src/index";

const LONG_S = "ſ";
const KELVIN = String.fromCodePoint(0x212a);

describe("anyCase", () => {
  it("matches each letter in upper and lower case", () => {
    expect("Feat. FEATURING feat".match(anyCase(/\bfeat\b/gu))).toEqual(["Feat", "feat"]);
    expect(anyCase(/^__NEXT$/u).test("__next")).toBe(true);
  });

  it("leaves a class and an escape as they are", () => {
    expect(String(anyCase(/^a[b-d\]e]\s\/\d$/gu))).toBe(String.raw`/^[aA][b-d\]e]\s\/\d$/gu`);
  });

  it("takes no other letter for an s or a k", () => {
    expect(anyCase(/^sk$/u).test("Sk")).toBe(true);
    expect(anyCase(/^sk$/u).test(`${LONG_S}${KELVIN}`)).toBe(false);
    expect(anyCase(/\bvs\b/u).test(`v${LONG_S}`)).toBe(false);
  });

  it("rejects a pattern that already sets the i flag", () => {
    expect(() => anyCase(/abc/iu)).toThrow("anyCase pattern must not set the i flag");
    expect(() => anyCase(/abc/giu)).toThrow("anyCase pattern must not set the i flag");
  });
});

describe("the paste's patterns take a long s and a Kelvin sign for no s or k", () => {
  it("in an ISRC", () => {
    expect(asIsrc("isrc skayk0600786")).toBe("SKAYK0600786");
    expect(asIsrc(`i${LONG_S}rc SKAYK0600786`)).toBeNull();
    expect(asIsrc(`${LONG_S}KAYK0600786`)).toBeNull();
    expect(asIsrc(`SKAY${KELVIN}0600786`)).toBeNull();
  });

  it("in a link's scheme and host", () => {
    expect(LINK_PATTERN.test("HTTPS://boppin.de")).toBe(true);
    expect(LINK_PATTERN.test(`http${LONG_S}://boppin.de`)).toBe(false);
    expect(parseLink(`${LONG_S}potify.com/track/4cOdK2wGLETKBW3PvgPWqT`)).toMatchObject({ kind: "words" });
  });
});
