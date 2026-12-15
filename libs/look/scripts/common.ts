// What the three writers share: the header every written file starts with, comments, and how a value reads.
import type { Build, Value } from "../src/values.ts";

export const REPO = new URL("../../../", import.meta.url);

export function header(comment: string): string {
  return `${comment} Written by ../libs/look/scripts/write.ts from ../libs/look/src/look.ts: change the look there and run
${comment} \`mise run //libs/look:write\`, never here. \`mise run check\` fails while this file is stale.
`;
}

/** `text` as doc comment lines of at most 120 characters, at `indent`. */
export function doc(text: string, indent: string, style: "/**" | "///"): string[] {
  const words = text.split(/\s+/);
  const lead = style === "///" ? `${indent}/// ` : `${indent} * `;
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (line !== "" && lead.length + line.length + 1 + word.length > 120) {
      lines.push(line);
      line = word;
    } else {
      line = line === "" ? word : `${line} ${word}`;
    }
  }
  lines.push(line);
  if (style === "///") return lines.map((each) => `${lead}${each}`);
  if (lines.length === 1 && indent.length + 7 + (lines[0] ?? "").length <= 120) return [`${indent}/** ${lines[0]} */`];
  return [`${indent}/**`, ...lines.map((each) => `${lead}${each}`), `${indent} */`];
}

const BUILD_NAMES: Record<Build, string> = { website: "boppin.de", ios: "the iOS boppin app", android: "the Android boppin app" };

/** What a value's comment says: what it is for, and for a value that differs on purpose, why and what the other builds have. */
export function about(value: Value, build: Build): string {
  if (typeof value.value === "number") return value.about;
  const { why, ...builds } = value.value;
  const others = (Object.keys(builds) as Build[]).filter((other) => other !== build).map((other) => `${BUILD_NAMES[other]} ${units(value.kind, builds[other], other)}`);
  return `${value.about} Differs on purpose: ${why} Elsewhere: ${others.join(", ")}.`;
}

export function camelToKebab(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

const LENGTH_UNITS: Record<Build, [length: string, text: string]> = { website: ["px", "px"], ios: ["pt", "pt"], android: ["dp", "sp"] };

/** A value as the build's own people read it, for comments. */
export function units(kind: Value["kind"], value: number | string, build: Build): string {
  if (typeof value === "string") return `\`${value}\``;
  switch (kind) {
    case "length":
      return `${value} ${LENGTH_UNITS[build][0]}`;
    case "text":
      return `${value} ${LENGTH_UNITS[build][1]}`;
    case "time":
      return `${value} ms`;
    case "angle":
      return `${value}°`;
    default:
      return String(value);
  }
}
