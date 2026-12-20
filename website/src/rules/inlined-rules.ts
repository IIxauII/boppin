type Part = (...args: readonly never[]) => unknown;

/**
 * A page script inlines each part's source, so a part reads nothing outside its arguments and holds no named function,
 * as the Worker's bundler (keepNames) adds a call to a helper after each one that the page doesn't have.
 */
export function partsSource(parts: Readonly<Record<string, Part>>): string {
  // By name, passed as an argument: the bundler may rename a function, and the page would look for its old name.
  return `{ ${Object.entries(parts)
    .map(([name, part]: readonly [string, Part]) => `${name}: ${part.toString()}`)
    .join(", ")} }`;
}
