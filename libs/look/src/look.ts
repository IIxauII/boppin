// boppin's look, the one place it is stated: boppin.de and both boppin apps draw from here. Its parts are in look/:
// colours, measures, motion, the drawn record and the paper grain. A change to one is written into each build by
// `mise run //libs/look:write`, and `mise run check` fails until it is.
//
// Each value says what it is for. A value that differs between the builds on purpose is written with `differs`,
// with why; every other value is the same in all three. The look holds the numbers the builds use, the waits and
// limits in src/rules.ts too, and the rule cases in libs/*/cases/ pin how the builds behave with them.
export { COLOURS, ROLES, type ColourName } from "./look/colours.ts";
export { GRAIN } from "./look/grain.ts";
export { MEASURES } from "./look/measures.ts";
export { CURVES, TIMES } from "./look/motion.ts";
export { EMPTY_SLEEVE, RECORD } from "./look/record.ts";
