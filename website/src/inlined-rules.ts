/**
 * For a page script that inlines rules written in parts: the parts by name, each as its own source, so the page runs
 * what the tests check. They go to the function that puts them together as an argument, as the Worker's bundler may
 * rename a function, and the page would look for it under its old name.
 */
export function partsSource(parts: Readonly<Record<string, (...args: never[]) => unknown>>): string {
  return `{ ${Object.entries(parts)
    .map(([name, part]) => `${name}: ${part.toString()}`)
    .join(", ")} }`;
}
