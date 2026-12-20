import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { KOTLIN, linkHostFiles, SWIFT } from "../scripts/link-hosts.ts";

const files = linkHostFiles();

it.each([...files.keys()])(
  "%s holds the link hosts as the Catalog has them (mise run //libs/catalog:marks writes them)",
  (path) => {
    expect(readFileSync(new URL(path, new URL("../../../", import.meta.url)), "utf8")).toBe(files.get(path));
  },
);

it("both boppin apps get every link host of a music app, a wildcard host as the Catalog writes it", () => {
  expect(files.get(SWIFT)).toContain('        "apple": ["music.apple.com", "geo.music.apple.com"],\n');
  expect(files.get(SWIFT)).toContain('        "bandcamp": ["*.bandcamp.com"],\n');
  expect(files.get(KOTLIN)).toContain('            "apple" to listOf("music.apple.com", "geo.music.apple.com"),\n');
  expect(files.get(KOTLIN)).toContain('            "bandcamp" to listOf("*.bandcamp.com"),\n');
});
