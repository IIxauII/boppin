import type { Child } from "hono/jsx";

// No text holds a NUL character.
const MARK = "\0";

export function withElements<Value extends string>(
  text: (values: Record<Value, string>) => string,
  elements: Readonly<Record<Value, Child>>,
): Child[] {
  const named: Readonly<Record<string, Child>> = elements;
  const markerOf = Object.fromEntries(Object.keys(named).map((name) => [name, `${MARK}${name}${MARK}`]));
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One marker for each key of `elements`, whose keys are the text's values.
  const parts = text(markerOf as Record<Value, string>).split(MARK);
  return parts.map((part, at) => (at % 2 === 1 ? named[part] : part));
}

/** The texts on both sides of the name, which in German sits mid-sentence ("In Spotify öffnen"). */
export function aroundName(
  text: (values: { readonly musicApp: string }) => string,
): readonly [before: string, after: string] {
  const [before = "", after = ""] = text({ musicApp: MARK }).split(MARK);
  return [before, after];
}
