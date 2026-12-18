import { angle, count, length, number, share, time, type Ring, type SheenStop, type Value } from "../values.ts";

/**
 * The turning record, as boppin.de draws it in CSS and the boppin apps in code. Fractions of the radius, unless
 * a value says otherwise.
 */
export const RECORD = {
  grooveBands: [
    { fadeIn: 0.42, from: 0.424, to: 0.61, fadeOut: 0.613 },
    { fadeIn: 0.624, from: 0.627, to: 0.79, fadeOut: 0.793 },
    { fadeIn: 0.801, from: 0.804, to: 0.955, fadeOut: 0.96 },
  ] satisfies Ring[],
  sheenRing: { fadeIn: 0.37, from: 0.38, to: 0.955, fadeOut: 0.96 } satisfies Ring,
  sheenStops: [
    { at: 0.02, grey: 0, a: 0 },
    { at: 0.08, grey: 170, a: 1 },
    { at: 0.15, grey: 0, a: 0 },
    { at: 0.49, grey: 0, a: 0 },
    { at: 0.58, grey: 150, a: 1 },
    { at: 0.66, grey: 0, a: 0 },
  ] satisfies SheenStop[],
  values: {
    grooveEvery: length("From one groove to the next.", 3),
    grooveWidth: length("A groove's line.", 1),
    sheenStart: angle(
      "Where the sheen's turn starts, clockwise from the top. It is blended by colour dodge, and still while the record turns.",
      -35,
    ),
    label: share("The label's diameter, a share of the record's.", 0.36),
    labelUnits: number("The label is drawn in a square this many units wide, as boppin.de's SVG is.", 200),
    labelRing: number("The label's ring's radius, in label units.", 84),
    labelRingStroke: number("The label's ring's stroke, in label units.", 1),
    labelRingOpacity: number("The label's ring's opacity.", 0.25),
    labelLineFrom: number("The label's line, from this far above the middle, in label units.", 70),
    labelLineTo: number("The label's line, to this far above the middle, in label units. Round caps.", 36),
    labelLineStroke: number("The label's line's stroke, in label units.", 2),
    spindle: share("The spindle's diameter, a share of the record's.", 0.028),
    rim: length("The rim's line, in dark alone.", 1),
    dustSeed: count("The dust's seed: the same dust every time.", 7),
    dustInner: number("Where the dust starts, a share of the radius.", 0.4),
    dustOuter: number("Where the dust ends, a share of the radius.", 0.95),
    dustArea: number("One speck for each this many square units of the ring.", 4400),
    speckOpacity: number("A speck's opacity at least.", 0.1),
    speckOpacityRange: number("Up to this much more.", 0.22),
    speckRadius: number("A speck's radius at least.", 0.3),
    speckRadiusRange: number("Up to this much more, by a random number to speckRadiusPower.", 0.7),
    speckRadiusPower: number("The power of that random number: the higher, the fewer specks are large.", 5),
    scratchOpacity: number("The scratch's opacity.", 0.12),
    scratchWidth: length("The scratch's line.", 0.5),
    scratchPlace: number("The scratch's radius: this far across the dust's ring at least.", 0.25),
    scratchPlaceRange: number("Up to this much further.", 0.6),
    scratchLength: number("The scratch's length in radians at least.", 0.05),
    scratchLengthRange: number("Up to this much longer.", 0.05),
    speedUp: time("How fast the record's speed eases towards a faster one: the time constant.", 600),
    speedDown: time("How fast the record's speed eases towards a slower one: the time constant.", 1200),
    speedStepMost: time(
      "The longest frame the speed eases over, so a frame after a pause moves no more than a normal one.",
      50,
    ),
  } satisfies Record<string, Value>,
};

/** The record drawn where a sleeve has no cover: diameters, shares of the sleeve's side. Colours: the empty sleeve's roles. */
export const EMPTY_SLEEVE = {
  record: share("The drawn record's diameter.", 0.84),
  label: share("The drawn label's diameter.", 0.6),
  spindle: share("The drawn spindle's diameter.", 0.052),
} satisfies Record<string, Value>;
