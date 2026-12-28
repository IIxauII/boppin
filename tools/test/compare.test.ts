import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { compareScreens, reportLines } from "../compare/compare.ts";
import { type Picture, readPng, writePng } from "../compare/png.ts";

const WIDTH = 100;
const HEIGHT = 100;

function plain(rgb: readonly [number, number, number]): Picture {
  const rgba = new Uint8Array(WIDTH * HEIGHT * 4);
  for (let i = 0; i < rgba.length; i += 4) rgba.set([...rgb, 255], i);
  return { width: WIDTH, height: HEIGHT, rgba };
}

function withPixels(picture: Picture, count: number, rgb: readonly [number, number, number]): Picture {
  const rgba = picture.rgba.slice();
  for (let i = 0; i < count; i++) rgba.set([...rgb, 255], i * 4);
  return { ...picture, rgba };
}

let references: string;
let screens: string;
let out: string;

beforeEach(() => {
  const root = mkdtempSync(join(tmpdir(), "compare-"));
  references = join(root, "references");
  screens = join(root, "screens");
  out = join(root, "out");
  mkdirSync(references);
  mkdirSync(screens);
  return () => {
    rmSync(root, { recursive: true, force: true });
  };
});

function put(folder: string, name: string, picture: Picture): void {
  writeFileSync(join(folder, name), writePng(picture));
}
const verdicts = (report: Awaited<ReturnType<typeof compareScreens>>) =>
  report.screens.map((screen) => [screen.name, screen.verdict]);

describe("comparing a screen with its reference", () => {
  it("passes a screen that is the same as its reference", async () => {
    put(references, "ios-launch-light.png", plain([255, 255, 255]));
    put(screens, "ios-launch-light.png", plain([255, 255, 255]));
    const report = await compareScreens({ references, screens, out });
    expect(report.passed).toBe(true);
    expect(verdicts(report)).toEqual([["ios-launch-light.png", "same"]]);
  });

  it("fails a screen that differs from its reference, and marks where in a diff picture", async () => {
    put(references, "ios-launch-dark.png", plain([0, 0, 0]));
    put(screens, "ios-launch-dark.png", withPixels(plain([0, 0, 0]), 50, [255, 255, 255]));
    const report = await compareScreens({ references, screens, out });
    expect(report.passed).toBe(false);
    expect(report.screens).toEqual([
      {
        name: "ios-launch-dark.png",
        verdict: "different",
        differingShare: 0.005,
        diff: join(out, "ios-launch-dark.diff.png"),
      },
    ]);
    const diff = readPng(readFileSync(join(out, "ios-launch-dark.diff.png")));
    expect([...diff.rgba.subarray(0, 4)]).toEqual([255, 0, 255, 255]);
    expect([...diff.rgba.subarray(50 * 4, 50 * 4 + 4)]).not.toEqual([255, 0, 255, 255]);
  });

  it("passes a screen within the tolerance: one stray pixel in 10,000, and every pixel a few levels off", async () => {
    put(references, "one-pixel.png", plain([200, 200, 200]));
    put(screens, "one-pixel.png", withPixels(plain([200, 200, 200]), 1, [0, 0, 0]));
    put(references, "a-few-levels.png", plain([200, 200, 200]));
    put(screens, "a-few-levels.png", plain([203, 197, 202]));
    const report = await compareScreens({ references, screens, out });
    expect(verdicts(report)).toEqual([
      ["a-few-levels.png", "same"],
      ["one-pixel.png", "same"],
    ]);
    expect(report.passed).toBe(true);
  });
});

describe("comparing sets of screens and references that don't match", () => {
  it("fails when a referenced screen wasn't captured", async () => {
    put(references, "ios-launch-light.png", plain([255, 255, 255]));
    const report = await compareScreens({ references, screens, out });
    expect(report.passed).toBe(false);
    expect(verdicts(report)).toEqual([["ios-launch-light.png", "missing"]]);
  });

  it("fails a screen with no reference, so a new screen comes with a new set", async () => {
    put(references, "ios-launch-light.png", plain([255, 255, 255]));
    put(screens, "ios-launch-light.png", plain([255, 255, 255]));
    put(screens, "ios-settings-light.png", plain([255, 255, 255]));
    const report = await compareScreens({ references, screens, out });
    expect(report.passed).toBe(false);
    expect(verdicts(report)).toEqual([
      ["ios-launch-light.png", "same"],
      ["ios-settings-light.png", "unreferenced"],
    ]);
  });

  it("fails when neither folder has any screens", async () => {
    const report = await compareScreens({ references, screens, out });
    expect(report).toEqual({ passed: false, screens: [] });
  });

  it("fails a screen of another size than its reference, saying both sizes", async () => {
    put(references, "ios-launch-light.png", plain([255, 255, 255]));
    put(screens, "ios-launch-light.png", { width: 50, height: 100, rgba: new Uint8Array(50 * 100 * 4).fill(255) });
    const report = await compareScreens({ references, screens, out });
    expect(report.passed).toBe(false);
    expect(report.screens).toEqual([
      { name: "ios-launch-light.png", verdict: "different", reason: "50 x 100, its reference 100 x 100" },
    ]);
  });
});

describe("what a Screens run says about each screen", () => {
  it("names every screen with its verdict, and what to do about a failing one", () => {
    const lines = reportLines({
      passed: false,
      screens: [
        { name: "a.png", verdict: "same" },
        { name: "b.png", verdict: "different", differingShare: 0.0123, diff: "/out/b.diff.png" },
        { name: "c.png", verdict: "different", reason: "50 x 100, its reference 100 x 100" },
        { name: "d.png", verdict: "missing" },
        { name: "e.png", verdict: "unreferenced" },
      ],
    });
    expect(lines).toEqual([
      "same          a.png",
      "different     b.png: 1.23% of its pixels differ, marked in b.diff.png",
      "different     c.png: 50 x 100, its reference 100 x 100",
      "missing       d.png: a reference with no screen of its name",
      "unreferenced  e.png: a screen with no reference",
      "Failed: 4 of 5 screens. A change you meant records a new set of references: git show origin/screenshots:CLAUDE.md",
    ]);
  });

  it("says it passed when every screen is the same", () => {
    expect(reportLines({ passed: true, screens: [{ name: "a.png", verdict: "same" }] }).at(-1)).toBe(
      "Passed: 1 screen, each the same as its reference.",
    );
  });

  it("says it failed when there are no screens or references to compare", () => {
    expect(reportLines({ passed: false, screens: [] })).toEqual(["Failed: no screens or references found to compare."]);
  });
});
