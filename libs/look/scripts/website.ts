import { COLOURS, CURVES, EMPTY_SLEEVE, GRAIN, MEASURES, RECORD, ROLES, TIMES } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import { valueFor } from "../src/values.ts";
import {
  camelToKebab,
  css,
  header,
  type NamedColour,
  type NamedCurve,
  type NamedRole,
  type NamedValue,
  type Values,
} from "./common.ts";
import { RECORD_DRAWING, RECORD_LABEL } from "./record-css.ts";

export const WEBSITE_LOOK = "website/src/rules/look.ts";

const entries = (values: Values) =>
  Object.entries(values).map(
    ([name, value]: NamedValue) => `  ${name}: ${JSON.stringify(valueFor(value, "website"))},`,
  );

function table(name: string, units: string, values: Values): string[] {
  return [`/** ${units} */`, `export const ${name} = {`, ...entries(values), "} as const;", ""];
}

export function colourProperties(mode: "light" | "dark"): string {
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
    `  light: ${JSON.stringify(colourProperties("light"))},`,
    `  dark: ${JSON.stringify(colourProperties("dark"))},`,
    "} as const;",
    "",
  ];
}

function record(): string[] {
  return [
    `export const RECORD_DRAWING = ${JSON.stringify(RECORD_DRAWING)};`,
    "",
    `export const RECORD_LABEL = ${JSON.stringify(RECORD_LABEL)} as const;`,
    "",
    "/** Lengths in px, times in ms, sheenStart in degrees, scratchLength in radians. */",
    "export const RECORD = {",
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
