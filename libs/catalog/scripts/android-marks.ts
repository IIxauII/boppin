// Imports name their .ts files and reach only files Node can run as they are, so `node` runs
// write-marks.ts with nothing built.
import { type Dirent, readdirSync } from "node:fs";
import { CATALOG } from "../src/catalog.ts";
import { MARKS, type Mark } from "../src/marks.ts";

export const ANDROID_RES = new URL("../../../android/app/src/main/res/", import.meta.url);

/** The start of each mark's drawable name, which sets the marks apart from the app's other drawables. */
const MARK_FILE_PREFIX = "music_app_";

/** The marks in ANDROID_RES's drawable folders now, by their path in it. */
export function androidMarksOnDisk(): string[] {
  return readdirSync(ANDROID_RES, { withFileTypes: true })
    .filter((folder: Readonly<Dirent>) => folder.isDirectory() && folder.name.startsWith("drawable"))
    .flatMap((folder: Readonly<Dirent>) =>
      readdirSync(new URL(`${folder.name}/`, ANDROID_RES))
        .filter((name) => name.startsWith(MARK_FILE_PREFIX) && name.endsWith(".xml"))
        .map((name) => `${folder.name}/${name}`),
    );
}

// The app's res/values*/colors.xml hold the ink, boppin.de's --fg, so a mark in it turns white at night as text does.
const INK = "@color/ink";

function argb(colour: string): string {
  const hex = colour.slice(1).toUpperCase();
  if (!/^([0-9A-F]{3}|[0-9A-F]{6})$/u.test(hex)) throw new Error(`Not a colour a vector drawable takes: ${colour}`);
  return `#FF${hex.length === 3 ? Array.from(hex, (digit) => digit + digit).join("") : hex}`;
}

const PARAMETERS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
const NUMBER = /^[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/u;
const FLAG = /^[\s,]*([01])/u;

// Simple Icons writes an arc's two flags run together with what follows ("a9.2 9.2 0 00-.2-2.2"), which
// SVG allows; whether every Android version's parser reads them so is untested, so each number is written
// apart instead, keeping its digits.
function pathData(d: string): string {
  const commands: string[] = [];
  let rest = d.trim();
  while (rest !== "") {
    const command = rest.charAt(0);
    const count = PARAMETERS[command.toLowerCase()];
    if (count === undefined) throw new Error(`Not path data: ${rest}`);
    rest = rest.slice(1);
    const numbers: string[] = [];
    let more = count > 0;
    while (more) {
      for (let i = 0; i < count; i++) {
        const match = (command.toLowerCase() === "a" && (i === 3 || i === 4) ? FLAG : NUMBER).exec(rest);
        if (match?.[1] === undefined) throw new Error(`Path data with too few numbers after ${command}: ${d}`);
        numbers.push(match[1]);
        rest = rest.slice(match[0].length);
      }
      more = NUMBER.test(rest);
    }
    commands.push(command + numbers.join(" "));
    rest = rest.trimStart();
  }
  return commands.join("");
}

interface Shape {
  readonly fill: string | undefined;
  readonly d: string;
}

const ELEMENT = /<(path|circle)\s([^>]*?)\s*\/>/gu;
const DRAWN: Record<string, readonly string[]> = { path: ["fill", "d"], circle: ["fill", "cx", "cy", "r"] };

// Anything else in a mark (another element, a fill-rule, a transform) would be dropped and the mark
// drawn wrong, so it stops the script instead.
function attributes(element: string, text: string): Map<string, string> {
  const attrs = new Map([...text.matchAll(/([\w-]+)="([^"]*)"/gu)].map((match) => [match[1] ?? "", match[2] ?? ""]));
  const unknown = [...attrs.keys()].filter((name) => DRAWN[element]?.includes(name) !== true);
  if (unknown.length > 0)
    throw new Error(`A mark's <${element}> has what a vector drawable can't draw: ${unknown.join(", ")}`);
  return attrs;
}

// A vector drawable has paths alone: a circle becomes two half arcs.
function shapes(body: string): Shape[] {
  const left = body.replaceAll(ELEMENT, "").trim();
  if (left !== "") throw new Error(`A mark's body holds what a vector drawable can't draw: ${left}`);
  return [...body.matchAll(ELEMENT)].map(([, element = "", text = ""]) => {
    const attrs = attributes(element, text);
    if (element === "path") return { fill: attrs.get("fill"), d: attrs.get("d") ?? "" };
    const cx = Number(attrs.get("cx"));
    const cy = Number(attrs.get("cy"));
    const r = Number(attrs.get("r"));
    return { fill: attrs.get("fill"), d: `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z` };
  });
}

function vector(mark: Mark, currentColorAs: string): string {
  const paths = shapes(mark.body).map(({ fill, d }) => {
    const colour = (fill ?? mark.fill) === "currentColor" ? currentColorAs : argb(fill ?? mark.fill);
    return `    <path
        android:fillColor="${colour}"
        android:pathData="${pathData(d)}" />
`;
  });
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by \`mise run //libs/catalog:marks\` from MARKS in libs/catalog/src/marks.ts: a change goes there. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
${paths.join("")}</vector>
`;
}

/** Every mark's vector drawable, by its path in ANDROID_RES: a mark with shades has a night one too. */
export function androidMarkFiles(): Map<string, string> {
  const files = new Map<string, string>();
  for (const { id } of CATALOG) {
    const mark = MARKS[id];
    const name = `${MARK_FILE_PREFIX}${id}.xml`;
    if (mark.shades === undefined) {
      files.set(`drawable/${name}`, vector(mark, INK));
    } else {
      files.set(`drawable/${name}`, vector(mark, argb(mark.shades.light)));
      files.set(`drawable-night/${name}`, vector(mark, argb(mark.shades.dark)));
    }
  }
  return files;
}
