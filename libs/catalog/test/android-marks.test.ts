import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATALOG } from "../src";
import { ANDROID_RES, androidMarkFiles, isAndroidMark } from "../scripts/android-marks.ts";

// This is what makes `mise run check` fail on marks the script hasn't written yet.
it("the Android boppin app holds the marks as the Catalog has them (mise run //libs/catalog:marks writes them)", () => {
  const res = fileURLToPath(ANDROID_RES);
  const written = new Map(
    readdirSync(res, { withFileTypes: true })
      .filter((folder) => folder.isDirectory() && folder.name.startsWith("drawable"))
      .flatMap((folder) =>
        readdirSync(join(res, folder.name))
          .filter(isAndroidMark)
          .map((name) => [`${folder.name}/${name}`, readFileSync(join(res, folder.name, name), "utf8")] as const),
      ),
  );
  expect(written).toEqual(androidMarkFiles());
});

describe("the music apps' marks for the Android boppin app", () => {
  const files = androidMarkFiles();

  it("are one vector drawable per music app in the Catalog, with a night one for a mark with shades", () => {
    expect([...files.keys()].filter((path) => path.startsWith("drawable/")).sort()).toEqual(
      CATALOG.map((musicApp) => `drawable/music_app_${musicApp.id}.xml`).sort(),
    );
    expect([...files.keys()].filter((path) => !path.startsWith("drawable/")).sort()).toEqual([
      "drawable-night/music_app_amazon.xml",
      "drawable-night/music_app_qqmusic.xml",
    ]);
  });

  it("give a mark in its brand colour a drawable in that colour", () => {
    expect(files.get("drawable/music_app_bandcamp.xml")).toBe(`<?xml version="1.0" encoding="utf-8"?>
<!-- Written by \`mise run //libs/catalog:marks\` from MARKS in libs/catalog/src/marks.ts: a change goes there. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FF408294"
        android:pathData="M0 18.8l7.4 -13.5H24l-7.4 13.5H0z" />
</vector>
`);
  });

  it("give a mark with shades its light colour by day and its dark one at night", () => {
    expect(files.get("drawable/music_app_amazon.xml")).toContain('android:fillColor="#FF0AA5B0"');
    expect(files.get("drawable-night/music_app_amazon.xml")).toContain('android:fillColor="#FF25D1DA"');
  });

  it("give a mark in the ink the ink's colour, which turns white at night as text does", () => {
    expect(files.get("drawable/music_app_tidal.xml")).toContain('android:fillColor="@color/ink"');
    expect(files.has("drawable-night/music_app_tidal.xml")).toBe(false);
  });

  it("draw a circle as a path, in its own colour, under the rest", () => {
    const spotify = files.get("drawable/music_app_spotify.xml") ?? "";
    expect(spotify).toContain(`    <path
        android:fillColor="#FF000000"
        android:pathData="M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0z" />
    <path
        android:fillColor="#FF1ED760"`);
  });

  it("separate an arc's flags, which Simple Icons writes run together", () => {
    expect(files.get("drawable/music_app_apple.xml")).toContain('android:pathData="M24 6.1a9.2 9.2 0 0 0 -.2 -2.2c');
    expect(files.get("drawable/music_app_soundcloud.xml")).toContain("a.7 .7 0 0 1 -.7 -.7v-8.8a.7 .7 0 0 1 .5 -.7");
  });
});
