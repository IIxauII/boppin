import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { type Picture, readPng, writePng } from "./png.ts";

/**
 * How far a screen may stray from its reference and still be the same. Kept small: references are recorded
 * on the runner that compares with them, so the same screen draws the same pixels. Tune on real runs (#53).
 * `channel`: the most a pixel's red, green, blue or alpha may be off and the pixel still count as the same.
 * `share`: the most pixels, as a share of all of them, that may differ and the screen still be the same.
 */
export interface Tolerance {
  readonly channel: number;
  readonly share: number;
}

export const TOLERANCE: Tolerance = { channel: 4, share: 0.0001 };

/** `missing`: a reference with no screen of its name; `unreferenced`: a screen with no reference of its name. */
export type Verdict = "same" | "different" | "missing" | "unreferenced";

export interface ScreenReport {
  readonly name: string;
  readonly verdict: Verdict;
  /** Of a different screen, the share of its pixels that differ. */
  readonly differingShare?: number;
  /** Of a different screen, the picture marking its differing pixels. */
  readonly diff?: string;
  /** Of a different screen that can't be compared pixel by pixel, why. */
  readonly reason?: string;
}

export interface Report {
  readonly passed: boolean;
  readonly screens: readonly ScreenReport[];
}

export interface Folders {
  readonly references: string;
  readonly screens: string;
  /** Where the diff pictures go. */
  readonly out: string;
}

const DIFF_MAGENTA = [255, 0, 255, 255];

export async function compareScreens(folders: Folders, tolerance: Tolerance = TOLERANCE): Promise<Report> {
  const references = await pngsIn(folders.references);
  const captured = await pngsIn(folders.screens);
  const screens: ScreenReport[] = [];
  for (const name of [...new Set([...references, ...captured])].toSorted()) {
    if (!captured.includes(name)) screens.push({ name, verdict: "missing" });
    else if (references.includes(name)) screens.push(await compareScreen(name, folders, tolerance));
    else screens.push({ name, verdict: "unreferenced" });
  }
  return { passed: screens.every((screen) => screen.verdict === "same"), screens };
}

async function pngsIn(folder: string): Promise<string[]> {
  return (await readdir(folder)).filter((name) => name.endsWith(".png"));
}

async function compareScreen(name: string, folders: Folders, tolerance: Tolerance): Promise<ScreenReport> {
  const reference = readPng(await readFile(join(folders.references, name)));
  const screen = readPng(await readFile(join(folders.screens, name)));
  if (screen.width !== reference.width || screen.height !== reference.height) {
    return {
      name,
      verdict: "different",
      reason: `${screen.width} x ${screen.height}, its reference ${reference.width} x ${reference.height}`,
    };
  }
  const { differing, diff } = difference(reference, screen, tolerance.channel);
  const differingShare = differing / (reference.width * reference.height);
  if (differingShare <= tolerance.share) return { name, verdict: "same" };
  await mkdir(folders.out, { recursive: true });
  const diffPath = join(folders.out, name.replace(/\.png$/u, ".diff.png"));
  await writeFile(diffPath, writePng(diff));
  return { name, verdict: "different", differingShare, diff: diffPath };
}

const ABOUT: Record<Verdict, (screen: ScreenReport) => string> = {
  same: () => "",
  different: (screen) =>
    screen.reason ??
    `${((screen.differingShare ?? 0) * 100).toFixed(2)}% of its pixels differ, marked in ${basename(screen.diff ?? "")}`,
  missing: () => "a reference with no screen of its name",
  unreferenced: () => "a screen with no reference",
};

export function reportLines(report: Report): string[] {
  const lines = report.screens.map((screen) => {
    const about = ABOUT[screen.verdict](screen);
    return `${screen.verdict.padEnd(14)}${screen.name}${about ? `: ${about}` : ""}`;
  });
  const total = report.screens.length;
  const failed = report.screens.filter((screen) => screen.verdict !== "same").length;
  lines.push(
    report.passed
      ? `Passed: ${total} ${total === 1 ? "screen" : "screens"}, each the same as its reference.`
      : `Failed: ${failed} of ${total} screens. A change you meant records a new set of references: git show origin/screenshots:CLAUDE.md`,
  );
  return lines;
}

/** Counts the differing pixels and draws them over a faded copy of the reference. */
function difference(reference: Picture, screen: Picture, channel: number): { differing: number; diff: Picture } {
  const rgba = new Uint8Array(reference.rgba.length);
  let differing = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    let differs = false;
    for (let c = i; c < i + 4; c++)
      if (Math.abs((reference.rgba[c] ?? 0) - (screen.rgba[c] ?? 0)) > channel) differs = true;
    if (differs) {
      differing++;
      rgba.set(DIFF_MAGENTA, i);
    } else {
      const [red = 0, green = 0, blue = 0] = reference.rgba.subarray(i, i + 3);
      const grey = 200 + Math.round((red + green + blue) / 15);
      rgba.set([grey, grey, grey, 255], i);
    }
  }
  return { differing, diff: { width: reference.width, height: reference.height, rgba } };
}
