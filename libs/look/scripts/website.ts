// boppin.de's look: website/src/look.ts, a module of plain values, as the website imports no library its
// package.json doesn't declare.
import { COLOURS, CURVES, EMPTY_SLEEVE, GRAIN, MEASURES, RECORD, ROLES, TIMES, type ColourName } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import {
  type Colour,
  type Curve,
  grey,
  type Rgba,
  type Ring,
  type Role,
  type SheenStop,
  type Value,
  valueFor,
} from "../src/values.ts";
import { ABOUT, camelToKebab, declared, doc, header } from "./common.ts";

export const WEBSITE_LOOK = "website/src/look.ts";

function css({ r, g, b, a }: Rgba): string {
  if (a === 1) return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  if (a === 0) return "transparent";
  return `rgba(${r},${g},${b},${a})`;
}

const entries = (values: Readonly<Record<string, Value>>) =>
  declared(values, "website", "  ", "/**", (name, value) => `${name}: ${JSON.stringify(valueFor(value, "website"))},`);

function table(name: string, comment: string, values: Readonly<Record<string, Value>>): string[] {
  return [...doc(comment, "", "/**"), `export const ${name} = {`, ...entries(values), "} as const;", ""];
}

const ring = ({ fadeIn, from, to, fadeOut }: Ring) =>
  `{ fadeIn: ${fadeIn}, from: ${from}, to: ${to}, fadeOut: ${fadeOut} }`;

function properties(mode: "light" | "dark"): string {
  const own = Object.entries(COLOURS).map(
    ([name, colour]: readonly [string, Colour]) => `--${camelToKebab(name)}:${css(colour[mode])}`,
  );
  const roles = Object.entries(ROLES).map(
    ([name, role]: readonly [string, Role<ColourName>]) => `--${camelToKebab(name)}:var(--${camelToKebab(role[mode])})`,
  );
  return [...own, ...roles].join(";");
}

function coloursIn(mode: "light" | "dark"): string[] {
  return [
    `  ${mode}: {`,
    ...Object.entries(COLOURS).map(
      ([name, colour]: readonly [string, Colour]) => `    ${name}: "${css(colour[mode])}",`,
    ),
    ...Object.entries(ROLES).map(
      ([name, role]: readonly [string, Role<ColourName>]) => `    ${name}: "${css(COLOURS[role[mode]][mode])}",`,
    ),
    "  },",
  ];
}

function colours(): string[] {
  return [
    ...doc(
      "The colours in light and dark, the roles by what they colour beside them. Each also as CSS custom properties, the name in kebab case: a role's refers to its colour's.",
      "",
      "/**",
    ),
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
    ...doc(ABOUT.record, "", "/**"),
    "export const RECORD = {",
    ...doc(
      "Where the grooves show: plain vinyl inside fadeIn, grooves from from to to, plain again after fadeOut.",
      "  ",
      "/**",
    ),
    "  grooveBands: [",
    ...RECORD.grooveBands.map((band: Ring) => `    ${ring(band)},`),
    "  ],",
    ...doc(ABOUT.sheenRing, "  ", "/**"),
    `  sheenRing: ${ring(RECORD.sheenRing)},`,
    ...doc(ABOUT.sheenStops, "  ", "/**"),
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
    ...table(
      "MEASURES",
      "Sizes in CSS pixels, shares as fractions. A string is CSS, where boppin.de's size scales with the window.",
      MEASURES,
    ),
    ...table("TIMES", "Times in milliseconds.", TIMES),
    ...doc(`${ABOUT.curves}, as CSS reads them.`, "", "/**"),
    "export const CURVES = {",
    ...Object.entries(CURVES).flatMap(([name, { about, x1, y1, x2, y2 }]: readonly [string, Curve]) => [
      ...doc(about, "  ", "/**"),
      `  ${name}: "cubic-bezier(${x1},${y1},${x2},${y2})",`,
    ]),
    "} as const;",
    "",
    ...table("RULES", ABOUT.rules("milliseconds"), RULES),
    ...record(),
    ...table(
      "EMPTY_SLEEVE",
      `${ABOUT.emptySleeve}, which a CSS radial gradient at closest-side reads as the same percentages.`,
      EMPTY_SLEEVE,
    ),
    ...doc(
      "The paper grain: an feTurbulence tile. Each pixel is the ink at an opacity of strength × the noise's red − strength / offsetDivisor.",
      "",
      "/**",
    ),
    "export const GRAIN = {",
    `  ink: { light: "${css(GRAIN.ink.light)}", dark: "${css(GRAIN.ink.dark)}" },`,
    ...entries(GRAIN.values),
    "} as const;",
  ];
  return `${lines.join("\n")}\n`;
}
