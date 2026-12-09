// Imports name their .ts files and reach only files Node can run as they are, so `node` runs
// write-marks.ts with nothing built.
import { CATALOG } from "../src/catalog.ts";
import { MARKS, type Mark } from "../src/marks.ts";

export const ANDROID_RES = new URL("../../../android/app/src/main/res/", import.meta.url);

const PREFIX = "music_app_";

/** Whether a file in one of ANDROID_RES's drawable folders is a mark the script wrote. */
export function isAndroidMark(name: string): boolean {
  return name.startsWith(PREFIX) && name.endsWith(".xml");
}

// The app's res/values*/colors.xml hold the ink, boppin.de's --fg, so a mark in it turns white at night as text does.
const INK = "@color/ink";

function argb(colour: string): string {
  const hex = colour.slice(1).toUpperCase();
  if (!/^([0-9A-F]{3}|[0-9A-F]{6})$/.test(hex)) throw new Error(`Not a colour a vector drawable takes: ${colour}`);
  return `#FF${hex.length === 3 ? [...hex].map((digit) => digit + digit).join("") : hex}`;
}

const PARAMETERS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
const NUMBER = /^[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/;
const FLAG = /^[\s,]*([01])/;

// Simple Icons writes an arc's two flags run together with what follows ("a9.2 9.2 0 00-.2-2.2"), which
// SVG allows; whether every Android version's parser reads them so is untested, so each number is written
// apart instead, keeping its digits.
function pathData(d: string): string {
  const commands: string[] = [];
  let rest = d.trim();
  while (rest !== "") {
    const command = /^[MmZzLlHhVvCcSsQqTtAa]/.exec(rest)?.[0];
    if (command === undefined) throw new Error(`Not path data: ${rest}`);
    rest = rest.slice(1);
    const count = PARAMETERS[command.toLowerCase()] ?? 0;
    const numbers: string[] = [];
    do {
      for (let i = 0; i < count; i++) {
        const match = (command.toLowerCase() === "a" && (i === 3 || i === 4) ? FLAG : NUMBER).exec(rest);
        if (match?.[1] === undefined) throw new Error(`Path data with too few numbers after ${command}: ${d}`);
        numbers.push(match[1]);
        rest = rest.slice(match[0].length);
      }
    } while (count > 0 && NUMBER.test(rest));
    commands.push(command + numbers.join(" "));
    rest = rest.trimStart();
  }
  return commands.join("");
}

interface Shape {
  fill: string | undefined;
  d: string;
}

function attributes(text: string): Map<string, string> {
  return new Map([...text.matchAll(/([\w-]+)="([^"]*)"/g)].map((match) => [match[1] ?? "", match[2] ?? ""]));
}

// A vector drawable has paths alone: a circle becomes two half arcs.
function shapes(body: string): Shape[] {
  const found: Shape[] = [];
  const rest = body.replace(/<(path|circle)\s([^>]*?)\s*\/>/g, (_, element: string, text: string) => {
    const attrs = attributes(text);
    const number = (name: string) => Number(attrs.get(name));
    if (element === "path") {
      found.push({ fill: attrs.get("fill"), d: attrs.get("d") ?? "" });
    } else {
      const [cx, cy, r] = [number("cx"), number("cy"), number("r")];
      found.push({ fill: attrs.get("fill"), d: `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z` });
    }
    return "";
  });
  if (rest.trim() !== "") throw new Error(`A mark's body holds what a vector drawable can't draw: ${rest}`);
  return found;
}

function vector(mark: Mark, currentColor: string): string {
  const paths = shapes(mark.body).map(({ fill, d }) => {
    const colour = (fill ?? mark.fill) === "currentColor" ? currentColor : argb(fill ?? mark.fill);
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
    const name = `${PREFIX}${id}.xml`;
    if (mark.shades === undefined) {
      files.set(`drawable/${name}`, vector(mark, INK));
    } else {
      files.set(`drawable/${name}`, vector(mark, argb(mark.shades.light)));
      files.set(`drawable-night/${name}`, vector(mark, argb(mark.shades.dark)));
    }
  }
  return files;
}
