// PROTOTYPE for #17: reads the branch's real workflow files and prints what a change to each path starts.
// node docs/prototypes/repo-layout/what-runs.mjs [path ...]
import { readFileSync } from "node:fs";
import { matchesGlob } from "node:path";

const at = (file) => readFileSync(new URL(`../../../.github/workflows/${file}`, import.meta.url), "utf8");
const list = (text, key) => {
  const block = text.match(new RegExp(`^    ${key}:\\n((?:      - .*\\n)+)`, "m"));
  return block ? [...block[1].matchAll(/- "(.*)"/g)].map((m) => m[1]) : [];
};
// GitHub's `**.md` matches at any depth; Node's glob needs `**/*.md`.
const glob = (g, path) => matchesGlob(path, g === "**.md" ? "**/*.md" : g);
// As GitHub does it: the last matching pattern wins, and a `!` pattern takes the path out again.
const hit = (globs, path) => globs.reduce((on, g) => (g.startsWith("!") ? (glob(g.slice(1), path) ? false : on) : on || glob(g, path)), false);

const ignore = list(at("deploy.yml"), "paths-ignore");
const ios = list(at("ios-build.yml"), "paths");
const android = list(at("android-build.yml"), "paths");

const paths = process.argv.slice(2).length ? process.argv.slice(2) : [
  "src/share-route.ts", "public/.well-known/assetlinks.json", "migrations/0003_x.sql", "package-lock.json", "a-new-file-at-the-root.ts",
  "ios/App/BoppinApp.swift", "ios/references.txt", "ios/fastlane/metadata/en-US/subtitle.txt",
  "android/app/build.gradle.kts", "android/references.txt",
  "api-answers/saved/bop.json", "src/ui/app-icons.ts", "scripts/marks/write.mjs", "scripts/compare/compare.mjs", "scripts/listing/images.txt",
  "GLOSSARY.md", "docs/adr/0003-x.md", ".github/workflows/ios-build.yml", ".github/workflows/deploy.yml",
];
const row = (c) => `| ${c.join(" | ")} |`;
console.log(row(["Changed path", "Worker deploy (on merge)", "iOS Build (on PR)", "Android Build (on PR)"]));
console.log(row(["---", "---", "---", "---"]));
for (const p of paths)
  console.log(row([`\`${p}\``, hit(ignore, p) ? "" : "yes", hit(ios, p) ? "yes" : "", hit(android, p) ? "yes" : ""]));
