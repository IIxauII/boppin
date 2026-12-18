// The shapes of the look's values, and the helpers src/look/ writes them with.

export type Build = "website" | "ios" | "android";

/** A colour in sRGB: channels 0 to 255, opacity 0 to 1. */
export interface Rgba {
  readonly r: number;
  readonly g: number;
  readonly b: number;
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

/** `top` laid over the opaque `under`, as one opaque colour. */
export function over(top: Rgba, under: Rgba): Rgba {
  const mix = (t: number, u: number) => Math.round(t * top.a + u * (1 - top.a));
  return { r: mix(top.r, under.r), g: mix(top.g, under.g), b: mix(top.b, under.b), a: 1 };
}

/** One sRGB channel of a colour, made linear for `luminance`. */
const linear = (value: number) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** WCAG 2.2's relative luminance. */
function luminance({ r, g, b }: Rgba): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG 2.2's contrast ratio of two opaque colours. */
export function contrast(one: Rgba, other: Rgba): number {
  const luminances = [luminance(one), luminance(other)];
  return (Math.max(...luminances) + 0.05) / (Math.min(...luminances) + 0.05);
}

export interface Colour {
  readonly about: string;
  readonly light: Rgba;
  readonly dark: Rgba;
}

/** Another name for one of the colours, in light and dark, for one thing that is drawn in it. */
export interface Role<Name extends string> {
  readonly about: string;
  readonly light: Name;
  readonly dark: Name;
}

/**
 * A value that differs between builds on purpose, with why. boppin.de's may be a CSS expression where it scales with
 * the window, where the boppin apps' is a number.
 */
export interface Differs {
  readonly website: number | string;
  readonly ios: number;
  readonly android: number;
  readonly why: string;
}

/**
 * - length: CSS pixels, points, dp. text: a text size, the same units at the default text size.
 * - share: a fraction of something the `about` names. number: a plain number.
 * - count: a whole number. time: milliseconds. angle: degrees.
 */
export type Kind = "length" | "text" | "share" | "number" | "count" | "time" | "angle";

export interface Value {
  readonly kind: Kind;
  readonly about: string;
  readonly value: number | Differs;
}

// Each keeps its value's own type, so the scripts read a value that is the same in every build as a number.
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

/** How far a move is at each moment of its time: a cubic Bézier from (0, 0) to (1, 1) by two control points, as CSS's cubic-bezier() takes them. */
export interface Curve {
  readonly about: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/** A ring of the record, as fractions of its radius: plain inside `fadeIn`, whole from `from` to `to`, gone after `fadeOut`. boppin.de draws the fades; the boppin apps draw `from` to `to` with hard edges. */
export interface Ring {
  readonly fadeIn: number;
  readonly from: number;
  readonly to: number;
  readonly fadeOut: number;
}

/** A stop of the record's sheen: `at` a fraction of the turn, a grey (0 to 255) at an opacity. */
export interface SheenStop {
  readonly at: number;
  readonly grey: number;
  readonly a: number;
}
