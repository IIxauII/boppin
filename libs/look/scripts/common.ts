import type { ColourName } from "../src/look.ts";
import type { Colour, Curve, Role, Value } from "../src/values.ts";

export const REPO = new URL("../../../", import.meta.url);

export function header(comment: string): string {
  return `${comment} Written by libs/look/scripts/write.ts from libs/look/src/look.ts: change the look there and run
${comment} \`mise run //libs/look:write\`, never here. \`mise run check\` fails while this file is stale.
`;
}

export type Values = Readonly<Record<string, Value>>;
export type NamedValue = readonly [string, Value];
export type NamedColour = readonly [string, Colour];
export type NamedRole = readonly [string, Role<ColourName>];
export type NamedCurve = readonly [string, Curve];

export function camelToKebab(name: string): string {
  return name.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);
}
