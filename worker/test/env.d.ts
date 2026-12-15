declare module "*?raw" {
  const text: string;
  export default text;
}

/** Vite's, which runs the tests: the rule case files are read by it. */
interface ImportMeta {
  glob<T>(pattern: string, options: { eager: true; import: "default" }): Record<string, T>;
}

declare namespace Cloudflare {
  interface Env {
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
    TEST_SECRET: string;
    TEST_ASSETS: Fetcher;
  }
}
