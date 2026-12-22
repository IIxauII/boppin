import { expect, it } from "vitest";

interface CaseFile {
  readonly cases: ReadonlyArray<{ readonly builds: readonly string[] }>;
}

declare global {
  interface ImportMeta {
    glob(
      pattern: string,
      options: { readonly eager: true; readonly import: "default" },
    ): Readonly<Record<string, CaseFile>>;
  }
}

const READ = [
  "../../libs/bop/cases/auto-open.json",
  "../../libs/bop/cases/boppin-link-addresses.json",
  "../../libs/bop/cases/covers.json",
  "../../libs/bop/cases/live-links.json",
  "../../libs/bop/cases/reading-a-bop.json",
  "../../libs/bop/cases/reading-a-live-links-message.json",
  "../../libs/bop/cases/song-line.json",
  "../../libs/catalog/cases/next-time.json",
  "../../libs/catalog/cases/saved-music-app-first.json",
  "../../libs/catalog/cases/saved-music-app-listed.json",
  "../../libs/paste/cases/link-row.json",
  "../../libs/paste/cases/longest-paste.json",
  "../../libs/paste/cases/reading-a-refusal.json",
  "../../libs/paste/cases/reading-suggestions.json",
  "../../libs/paste/cases/refusal-sentences.json",
  "../../libs/paste/cases/song-search-letters.json",
  "../../libs/paste/cases/suggestions.json",
  "../../libs/paste/cases/the-wait.json",
];

const PAGE_HAS_THE_LIST = "boppin.de's Settings page comes with its list of music apps.";

const NOT_FOLLOWED: Readonly<Record<string, string>> = {
  "../../libs/bop/cases/sending-a-song-link-on.json": "Open in my music app and Catching are the boppin apps' alone.",
  "../../libs/catalog/cases/first-open-slides.json": "boppin.de has no First-open slides.",
  "../../libs/catalog/cases/link-hosts.json": "Only the boppin apps are handed a link to open.",
  "../../libs/catalog/cases/music-app-list.json": PAGE_HAS_THE_LIST,
  "../../libs/catalog/cases/reading-the-music-app-list.json": PAGE_HAS_THE_LIST,
  "../../libs/catalog/cases/version.json": "boppin.de has no version to show.",
  "../../libs/paste/cases/typed-or-pasted.json": "The browser tells boppin.de a paste from typing.",
};

const files = Object.entries(import.meta.glob("../../libs/*/cases/*.json", { eager: true, import: "default" }));

const caseFiles = ({ namingTheWebsite }: { readonly namingTheWebsite: boolean }) =>
  files
    .filter(
      ([, { cases }]: readonly [string, CaseFile]) =>
        cases.some(({ builds }) => builds.includes("website")) === namingTheWebsite,
    )
    .map(([path]: readonly [string, CaseFile]) => path)
    .toSorted();

it("reads every rule case in the libraries that names the website", () => {
  expect(caseFiles({ namingTheWebsite: true })).toEqual(READ);
});

it("lists every rule case in the libraries that it doesn't follow, and why", () => {
  expect(caseFiles({ namingTheWebsite: false })).toEqual(Object.keys(NOT_FOLLOWED));
});
