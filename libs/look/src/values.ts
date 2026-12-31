import type { Rgb } from "./contrast.ts";
export { contrast, luminance, type Rgb } from "./contrast.ts";

export type Build = "website" | "ios" | "android";

/** sRGB: channels from 0 to 255, opacity from 0 to 1. */
export interface Rgba extends Rgb {
  readonly a: number;
}

export function hex(value: string): Rgba {
  const match = /^#([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})$/u.exec(value);
  if (match === null) throw new Error(`not a #rrggbb colour: ${value}`);
  return { r: parseInt(match[1] ?? "", 16), g: parseInt(match[2] ?? "", 16), b: parseInt(match[3] ?? "", 16), a: 1 };
}

export function grey(channel: number, a: number): Rgba {
  return { r: channel, g: channel, b: channel, a };
}

export function black(a: number): Rgba {
  return grey(0, a);
}

export function white(a: number): Rgba {
  return grey(255, a);
}

/** `under` has to be opaque. */
export function over(top: Rgba, under: Rgba): Rgba {
  const mix = (t: number, u: number) => Math.round(t * top.a + u * (1 - top.a));
  return { r: mix(top.r, under.r), g: mix(top.g, under.g), b: mix(top.b, under.b), a: 1 };
}

export interface Colour {
  readonly about: string;
  readonly light: Rgba;
  readonly dark: Rgba;
}

export interface Role<Name extends string> {
  readonly about: string;
  readonly light: Name;
  readonly dark: Name;
}

export interface Differs {
  /** A string is a CSS expression. */
  readonly website: number | string;
  readonly ios: number;
  readonly android: number;
  readonly why: string;
}

/** Lengths and texts are in CSS pixels, points or dp, times in milliseconds, angles in degrees. */
export type Kind = "length" | "text" | "share" | "number" | "count" | "time" | "angle";

export interface Value {
  readonly kind: Kind;
  readonly about: string;
  readonly value: number | Differs;
}

type Accepted<Of extends Kind> = Of extends "number" | "count" | "angle" ? number : Value["value"];
const ofKind =
  <Of extends Kind>(kind: Of) =>
  <Own extends Accepted<Of>>(about: string, value: Own) => ({ kind, about, value });
export const length = ofKind("length");
export const text = ofKind("text");
export const share = ofKind("share");
export const time = ofKind("time");
export const number = ofKind("number");
export const count = ofKind("count");
export const angle = ofKind("angle");

export function differs(
  values: { readonly website: number | string; readonly apps: number } | Omit<Differs, "why">,
  why: string,
): Differs {
  return "apps" in values
    ? { website: values.website, ios: values.apps, android: values.apps, why }
    : { ...values, why };
}

export function valueFor(value: Value, build: "ios" | "android"): number;
export function valueFor(value: Value, build: Build): number | string;
export function valueFor(value: Value, build: Build): number | string {
  return typeof value.value === "number" ? value.value : value.value[build];
}

export interface Curve {
  readonly about: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/** Fractions of the record's radius. Only boppin.de draws the fades. */
export interface Ring {
  readonly fadeIn: number;
  readonly from: number;
  readonly to: number;
  readonly fadeOut: number;
}

/** `at` is a fraction of the turn, `grey` from 0 to 255. */
export interface SheenStop {
  readonly at: number;
  readonly grey: number;
  readonly a: number;
}
