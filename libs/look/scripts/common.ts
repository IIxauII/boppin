// What the three writers share: the header every written file starts with, comments, and how a value reads.
import type { ColourName } from "../src/look.ts";
import { type Build, type Colour, type Curve, type Role, type Value, valueFor } from "../src/values.ts";

export const REPO = new URL("../../../", import.meta.url);

export function header(comment: string): string {
  return `${comment} Written by libs/look/scripts/write.ts from libs/look/src/look.ts: change the look there and run
${comment} \`mise run //libs/look:write\`, never here. \`mise run check\` fails while this file is stale.
`;
}

type DocStyle = "/**" | "///";

export function doc(text: string, indent: string, style: DocStyle): string[] {
  const words = text.split(/\s+/u);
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

const BUILD_NAMES: Record<Build, string> = {
  website: "boppin.de",
  ios: "the iOS boppin app",
  android: "the Android boppin app",
};

/** What each written file says of the look's parts. A build's own words about one stay in its writer. */
export const ABOUT = {
  curves: "The curves the moves follow",
  rules: (times: string) => `The numbers the rule cases pin: times in ${times}, turns a minute.`,
  record: "The turning record: fractions of its radius unless a value says otherwise.",
  grooveBands: "Where the grooves show; the vinyl between them is plain.",
  sheenRing: "The ring the sheen shows in.",
  sheenStops: "The sheen's stops around its turn, clear before the first and after the last.",
  emptySleeve: "The record drawn where a sleeve has no cover: diameters as shares of the sleeve's side",
  grain: (tile: string, unit: string) =>
    `The paper grain behind every screen: ${tile}, a tile the script draws in light and dark, repeated at its size in ${unit}.`,
};

/** The look's parts, and one entry of each, as the writers go through them. */
export type Values = Readonly<Record<string, Value>>;
export type NamedColour = readonly [string, Colour];
export type NamedRole = readonly [string, Role<ColourName>];
export type NamedCurve = readonly [string, Curve];

/** A build's values, each under its comment, as `write` declares it. */
export function declared(
  entries: Values,
  build: Build,
  indent: string,
  style: DocStyle,
  write: (name: string, value: Value) => string,
): string[] {
  return Object.entries(entries).flatMap(([name, value]: readonly [string, Value]) => [
    ...doc(about(value, build), indent, style),
    `${indent}${write(name, value)}`,
  ]);
}

/** What a value's comment says: what it is for, and for a value that differs on purpose, why and what the other builds have. */
function about(value: Value, build: Build): string {
  if (typeof value.value === "number") return value.about;
  const others = (["website", "ios", "android"] as const)
    .filter((other) => other !== build)
    .map((other) => `${BUILD_NAMES[other]} ${units(value.kind, valueFor(value, other), other)}`);
  return `${value.about} Differs on purpose: ${value.value.why} Elsewhere: ${others.join(", ")}.`;
}

export function camelToKebab(name: string): string {
  return name.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);
}

const LENGTH_UNITS: Record<Build, [length: string, text: string]> = {
  website: ["px", "px"],
  ios: ["pt", "pt"],
  android: ["dp", "sp"],
};

/** A value as the build's own people read it, for comments. */
function units(kind: Value["kind"], value: number | string, build: Build): string {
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
