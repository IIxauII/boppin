import { COLOURS, CURVES, EMPTY_SLEEVE, GRAIN, MEASURES, RECORD, ROLES, TIMES } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import { grey, type Rgba, type Ring, type SheenStop, valueFor } from "../src/values.ts";
import {
  camelToKebab,
  header,
  type NamedColour,
  type NamedCurve,
  type NamedRole,
  type NamedValue,
  type Values,
} from "./common.ts";

export const WEBSITE_LOOK = "website/src/rules/look.ts";

function css({ r, g, b, a }: Rgba): string {
  if (a === 1) return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  if (a === 0) return "transparent";
  return `rgba(${r},${g},${b},${a})`;
}

const entries = (values: Values) =>
  Object.entries(values).map(
    ([name, value]: NamedValue) => `  ${name}: ${JSON.stringify(valueFor(value, "website"))},`,
  );

function table(name: string, units: string, values: Values): string[] {
  return [`/** ${units} */`, `export const ${name} = {`, ...entries(values), "} as const;", ""];
}

const ring = ({ fadeIn, from, to, fadeOut }: Ring) =>
  `{ fadeIn: ${fadeIn}, from: ${from}, to: ${to}, fadeOut: ${fadeOut} }`;

function properties(mode: "light" | "dark"): string {
  const own = Object.entries(COLOURS).map(
    ([name, colour]: NamedColour) => `--${camelToKebab(name)}:${css(colour[mode])}`,
  );
  const roles = Object.entries(ROLES).map(
    ([name, role]: NamedRole) => `--${camelToKebab(name)}:var(--${camelToKebab(role[mode])})`,
  );
  return [...own, ...roles].join(";");
}

function coloursIn(mode: "light" | "dark"): string[] {
  return [
    `  ${mode}: {`,
    ...Object.entries(COLOURS).map(([name, colour]: NamedColour) => `    ${name}: "${css(colour[mode])}",`),
    ...Object.entries(ROLES).map(([name, role]: NamedRole) => `    ${name}: "${css(COLOURS[role[mode]][mode])}",`),
    "  },",
  ];
}

function colours(): string[] {
  return [
    "export const COLOURS = {",
    ...coloursIn("light"),
    ...coloursIn("dark"),
    "} as const;",
    "",
    "export const COLOUR_PROPERTIES = {",
    `  light: ${JSON.stringify(properties("light"))},`,
    `  dark: ${JSON.stringify(properties("dark"))},`,
    "} as const;",
    "",
  ];
}

function record(): string[] {
  return [
    "/** Rings in shares of the radius, lengths in px, times in ms, sheenStart in degrees, scratchLength in radians. */",
    "export const RECORD = {",
    "  grooveBands: [",
    ...RECORD.grooveBands.map((band: Ring) => `    ${ring(band)},`),
    "  ],",
    `  sheenRing: ${ring(RECORD.sheenRing)},`,
    "  sheenStops: [",
    ...RECORD.sheenStops.map((stop: SheenStop) => `    { at: ${stop.at}, colour: "${css(grey(stop.grey, stop.a))}" },`),
    "  ],",
    ...entries(RECORD.values),
    "} as const;",
    "",
  ];
}

export function websiteLook(): string {
  const lines = [
    header("//"),
    ...colours(),
    ...table("MEASURES", "Sizes in CSS pixels.", MEASURES),
    ...table("TIMES", "In milliseconds.", TIMES),
    "export const CURVES = {",
    ...Object.entries(CURVES).map(
      ([name, { x1, y1, x2, y2 }]: NamedCurve) => `  ${name}: "cubic-bezier(${x1},${y1},${x2},${y2})",`,
    ),
    "} as const;",
    "",
    ...table("RULES", "Times in milliseconds, speeds in turns a minute.", RULES),
    ...record(),
    ...table("EMPTY_SLEEVE", "Diameters in shares of the sleeve's side.", EMPTY_SLEEVE),
    "export const GRAIN = {",
    `  ink: { light: "${css(GRAIN.ink.light)}", dark: "${css(GRAIN.ink.dark)}" },`,
    ...entries(GRAIN.values),
    "} as const;",
  ];
  return `${lines.join("\n")}\n`;
}
