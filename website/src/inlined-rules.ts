type Part = (...args: readonly never[]) => unknown;

/**
 * For a page script that inlines rules written in parts: the parts by name, each as its own source, so the page runs
 * what the tests check. Each part reads nothing outside its arguments, and holds no named function: the Worker's bundler
 * (keepNames) puts a call to its own helper after each one, which the page doesn't have. The parts go to the function
 * that puts them together as an argument, as the bundler may rename a function, and the page would look for it under its
 * old name.
 */
export function partsSource(parts: Readonly<Record<string, Part>>): string {
  return `{ ${Object.entries(parts)
    .map(([name, part]: readonly [string, Part]) => `${name}: ${part.toString()}`)
    .join(", ")} }`;
}
