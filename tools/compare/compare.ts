import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { type Picture, readPng, writePng } from "./png.ts";

export interface Tolerance {
  readonly channel: number;
  readonly share: number;
}

/** Small, since the runner that compares also recorded the references: the same screen draws the same pixels. */
export const TOLERANCE: Tolerance = { channel: 4, share: 0.0001 };

export type Verdict = "same" | "different" | "missing" | "unreferenced";

export interface ScreenReport {
  readonly name: string;
  readonly verdict: Verdict;
  readonly differingShare?: number;
  readonly diff?: string;
  readonly reason?: string;
}

export interface Report {
  readonly passed: boolean;
  readonly screens: readonly ScreenReport[];
}

export interface Folders {
  readonly references: string;
  readonly screens: string;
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
  return { passed: screens.length > 0 && screens.every((screen) => screen.verdict === "same"), screens };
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
  if (total === 0) {
    lines.push("Failed: no screens or references found to compare.");
    return lines;
  }
  lines.push(
    report.passed
      ? `Passed: ${total} ${total === 1 ? "screen" : "screens"}, each the same as its reference.`
      : `Failed: ${failed} of ${total} screens. A change you meant records a new set of references: git show origin/screenshots:AGENTS.md`,
  );
  return lines;
}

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
