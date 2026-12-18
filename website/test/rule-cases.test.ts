import { expect, it } from "vitest";

// The rule cases boppin.de shares with the boppin apps: each function the pages run is checked
// against every case of its rule, in rule-cases/. A case's test is named in one line.

declare global {
  interface ImportMeta {
    glob(
      pattern: string,
      options: { eager: true; import: "default" },
    ): Record<string, { cases: { builds: string[] }[] }>;
  }
}

const READ = [
  "../../libs/bop/cases/auto-open.json",
  "../../libs/bop/cases/boppin-link-addresses.json",
  "../../libs/bop/cases/covers.json",
  "../../libs/bop/cases/live-links.json",
  "../../libs/bop/cases/song-line.json",
  "../../libs/catalog/cases/next-time.json",
  "../../libs/catalog/cases/saved-music-app-first.json",
  "../../libs/catalog/cases/saved-music-app-listed.json",
  "../../libs/paste/cases/link-row.json",
  "../../libs/paste/cases/longest-paste.json",
  "../../libs/paste/cases/refusal-sentences.json",
  "../../libs/paste/cases/song-search-letters.json",
  "../../libs/paste/cases/suggestions.json",
  "../../libs/paste/cases/the-wait.json",
];

// A rule case the website follows but doesn't read would let boppin.de drift from it unseen.
it("reads every rule case in the libraries that names the website", () => {
  const files = import.meta.glob("../../libs/*/cases/*.json", { eager: true, import: "default" });
  const followed = Object.entries(files).filter(([, { cases }]) =>
    cases.some(({ builds }) => builds.includes("website")),
  );
  expect(followed.map(([path]) => path).toSorted()).toEqual(READ);
});
