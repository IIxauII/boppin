declare module "*?raw" {
  const text: string;
  export default text;
}

/** Vite's, which runs the tests: the rule case files are read by it. */
interface ImportMeta {
  glob<T>(pattern: string, options: { eager: true; import: "default" }): Record<string, T>;
}
