// boppin.de's look: website/src/look.ts, a module of plain values, as the website imports no library its
// package.json doesn't declare.
import { COLOURS, CURVES, EMPTY_SLEEVE, GRAIN, MEASURES, RECORD, ROLES, TIMES, type ColourName } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import type { Rgba, Value } from "../src/values.ts";
import { about, camelToKebab, doc, header } from "./common.ts";

export const WEBSITE_LOOK = "website/src/look.ts";

export function css({ r, g, b, a }: Rgba): string {
  if (a === 1) return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  if (a === 0) return "transparent";
  return `rgba(${r},${g},${b},${a})`;
}

function values(name: string, comment: string, entries: Record<string, Value>): string[] {
  return [
    ...doc(comment, "", "/**"),
    `export const ${name} = {`,
    ...Object.entries(entries).flatMap(([key, value]) => {
      const own = typeof value.value === "number" ? value.value : value.value.website;
      return [...doc(about(value, "website"), "  ", "/**"), `  ${key}: ${JSON.stringify(own)},`];
    }),
    "} as const;",
    "",
  ];
}

function properties(mode: "light" | "dark"): string {
  const own = Object.entries(COLOURS).map(([name, colour]) => `--${camelToKebab(name)}:${css(colour[mode])}`);
  const roles = Object.entries(ROLES).map(([name, role]) => `--${camelToKebab(name)}:var(--${camelToKebab(role[mode])})`);
  return [...own, ...roles].join(";");
}

function colours(mode: "light" | "dark"): string[] {
  return [
    `  ${mode}: {`,
    ...Object.entries(COLOURS).map(([name, colour]) => `    ${name}: "${css(colour[mode])}",`),
    ...Object.entries(ROLES).map(([name, role]) => `    ${name}: "${css(COLOURS[role[mode] as ColourName][mode])}",`),
    "  },",
  ];
}

export function websiteLook(): string {
  const ring = (each: { fadeIn: number; from: number; to: number; fadeOut: number }) =>
    `{ fadeIn: ${each.fadeIn}, from: ${each.from}, to: ${each.to}, fadeOut: ${each.fadeOut} }`;
  const lines = [
    header("//"),
    ...doc(
      "The colours in light and dark, the roles by what they colour beside them. Each also as CSS custom properties, the name in kebab case: a role's refers to its colour's.",
      "",
      "/**",
    ),
    "export const COLOURS = {",
    ...colours("light"),
    ...colours("dark"),
    "} as const;",
    "",
    "export const COLOUR_PROPERTIES = {",
    `  light: ${JSON.stringify(properties("light"))},`,
    `  dark: ${JSON.stringify(properties("dark"))},`,
    "} as const;",
    "",
    ...values("MEASURES", "Sizes in CSS pixels, shares as fractions. A string is CSS, where boppin.de's size scales with the window.", MEASURES),
    ...values("TIMES", "Times in milliseconds.", TIMES),
    ...doc("The curves the moves follow, as CSS reads them.", "", "/**"),
    "export const CURVES = {",
    ...Object.entries(CURVES).flatMap(([name, { about, x1, y1, x2, y2 }]) => [...doc(about, "  ", "/**"), `  ${name}: "cubic-bezier(${x1},${y1},${x2},${y2})",`]),
    "} as const;",
    "",
    ...values("RULES", "The numbers the rule cases pin: times in milliseconds, turns a minute.", RULES),
    ...doc("The turning record: fractions of its radius unless a value says otherwise.", "", "/**"),
    "export const RECORD = {",
    ...doc("Where the grooves show: plain vinyl inside fadeIn, grooves from from to to, plain again after fadeOut.", "  ", "/**"),
    "  grooveBands: [",
    ...RECORD.grooveBands.map((band) => `    ${ring(band)},`),
    "  ],",
    ...doc("The ring the sheen shows in.", "  ", "/**"),
    `  sheenRing: ${ring(RECORD.sheenRing)},`,
    ...doc("The sheen's stops around its turn, clear before the first and after the last.", "  ", "/**"),
    "  sheenStops: [",
    ...RECORD.sheenStops.map((stop) => `    { at: ${stop.at}, colour: "${css({ r: stop.grey, g: stop.grey, b: stop.grey, a: stop.a })}" },`),
    "  ],",
    ...Object.entries(RECORD.values).flatMap(([key, value]) => [...doc(about(value, "website"), "  ", "/**"), `  ${key}: ${JSON.stringify(value.value)},`]),
    "} as const;",
    "",
    ...values(
      "EMPTY_SLEEVE",
      "The record drawn where a sleeve has no cover: diameters as shares of the sleeve's side, which a CSS radial gradient at closest-side reads as the same percentages.",
      EMPTY_SLEEVE,
    ),
    ...doc("The paper grain: an feTurbulence tile. Each pixel is the ink at an opacity of strength × the noise's red − strength / offsetDivisor.", "", "/**"),
    "export const GRAIN = {",
    `  ink: { light: "${css(GRAIN.ink.light)}", dark: "${css(GRAIN.ink.dark)}" },`,
    ...Object.entries(GRAIN.values).flatMap(([key, value]) => [...doc(about(value, "website"), "  ", "/**"), `  ${key}: ${JSON.stringify(value.value)},`]),
    "} as const;",
  ];
  return `${lines.join("\n")}\n`;
}
