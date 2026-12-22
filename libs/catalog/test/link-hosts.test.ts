import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ANDROID_MANIFEST, KOTLIN, linkHostFiles, REPO, SWIFT } from "../scripts/link-hosts.ts";
import { CATALOG } from "../src/catalog.ts";

const files = linkHostFiles();

it.each([...files.keys()])(
  "%s holds the link hosts as the Catalog has them (mise run //libs/catalog:marks writes them)",
  (path) => {
    expect(readFileSync(new URL(path, REPO), "utf8")).toBe(files.get(path));
  },
);

it("both boppin apps get every link host of a music app, a wildcard host as the Catalog writes it", () => {
  expect(files.get(SWIFT)).toContain('        "apple": ["music.apple.com", "geo.music.apple.com"],\n');
  expect(files.get(SWIFT)).toContain('        "bandcamp": ["*.bandcamp.com"],\n');
  expect(files.get(KOTLIN)).toContain('            "apple" to listOf("music.apple.com", "geo.music.apple.com"),\n');
  expect(files.get(KOTLIN)).toContain('            "bandcamp" to listOf("*.bandcamp.com"),\n');
});

describe("the intent filter that catches the music apps' song links on Android", () => {
  const screen =
    /<activity\s+android:name="\.OpenInMyMusicAppActivity"[\s\S]*?<\/activity>/u.exec(
      files.get(ANDROID_MANIFEST) ?? "",
    )?.[0] ?? "";
  const filter =
    /<intent-filter[^>]*>(?:(?!<\/intent-filter>)[\s\S])*android\.intent\.action\.VIEW[\s\S]*?<\/intent-filter>/u.exec(
      screen,
    )?.[0] ?? "";

  it("lists every link host in the Catalog", () => {
    const hosts = [...filter.matchAll(/android:host="([^"]*)"/gu)].map(([, host]) => host);
    expect(hosts).toEqual(CATALOG.flatMap(({ linkHosts = [] }) => linkHosts));
  });

  it("asks for no verification, as the addresses are other companies'", () => {
    expect(filter).toMatch(/^<intent-filter android:autoVerify="false">/u);
  });
});
