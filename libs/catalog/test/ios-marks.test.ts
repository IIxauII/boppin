import { type Dirent, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATALOG } from "../src";
import { IOS_ASSETS, iosMarkFiles, MARKS_FOLDER } from "../scripts/ios-marks.ts";

// This is what makes `mise run check` fail on marks the script hasn't written yet.
it("the iOS boppin app holds the marks as the Catalog has them (mise run //libs/catalog:marks writes them)", () => {
  const assets = fileURLToPath(IOS_ASSETS);
  const written = new Map(
    readdirSync(join(assets, MARKS_FOLDER), { recursive: true, withFileTypes: true })
      // Not the .DS_Store a Mac's Finder leaves, which git ignores too.
      .filter((entry: Readonly<Dirent>) => !entry.name.startsWith("."))
      .filter((entry: Readonly<Dirent>) => entry.isFile())
      .map((entry: Readonly<Dirent>) => {
        const path = join(entry.parentPath, entry.name);
        return [relative(assets, path), readFileSync(path, "utf8")] as const;
      }),
  );
  expect(written).toEqual(iosMarkFiles());
});

const files = iosMarkFiles();

describe("the music apps' marks for the iOS boppin app", () => {
  it("are one image set per music app in the Catalog, in one folder", () => {
    const imageSets = new Set(
      [...files.keys()].filter((path) => path !== "MusicApps/Contents.json").map((path) => path.split("/")[1]),
    );
    expect(imageSets).toEqual(new Set(CATALOG.map((musicApp) => `${musicApp.id}.imageset`)));
    expect(files.get("MusicApps/Contents.json")).toBe(`{
  "info" : {
    "author" : "xcode",
    "version" : 1
  },
  "properties" : {
    "provides-namespace" : true
  }
}
`);
  });

  it("give a mark in its brand colour one SVG in that colour", () => {
    expect(files.get("MusicApps/bandcamp.imageset/bandcamp.svg")).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="#408294"><path d="M0 18.8l7.4-13.5H24l-7.4 13.5H0z"/></svg>\n',
    );
    expect(files.get("MusicApps/bandcamp.imageset/Contents.json")).toBe(`{
  "images" : [
    {
      "filename" : "bandcamp.svg",
      "idiom" : "universal"
    }
  ],
  "info" : {
    "author" : "xcode",
    "version" : 1
  },
  "properties" : {
    "preserves-vector-representation" : true
  }
}
`);
  });
});

describe("the iOS marks that change with the appearance", () => {
  it("give a mark with shades an SVG for light and one for dark", () => {
    expect(files.get("MusicApps/amazon.imageset/amazon.svg")).toContain('fill="#0aa5b0"');
    expect(files.get("MusicApps/amazon.imageset/amazon-dark.svg")).toContain('fill="#25d1da"');
    expect(files.get("MusicApps/amazon.imageset/Contents.json")).toBe(`{
  "images" : [
    {
      "filename" : "amazon.svg",
      "idiom" : "universal"
    },
    {
      "appearances" : [
        {
          "appearance" : "luminosity",
          "value" : "dark"
        }
      ],
      "filename" : "amazon-dark.svg",
      "idiom" : "universal"
    }
  ],
  "info" : {
    "author" : "xcode",
    "version" : 1
  },
  "properties" : {
    "preserves-vector-representation" : true
  }
}
`);
  });

  it("give a mark in the ink a template, which the boppin app tints as it tints its text", () => {
    expect(files.get("MusicApps/tidal.imageset/tidal.svg")).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="#000"><path d="M12 4l-4 4-4-4-4 4 4 4 4-4 4 4-4 4 4 4 4-4-4-4 4-4-4-4zm4 4 4-4 4 4-4 4z"/></svg>\n',
    );
    expect(files.get("MusicApps/tidal.imageset/Contents.json")).toContain(`"properties" : {
    "preserves-vector-representation" : true,
    "template-rendering-intent" : "template"
  }`);
  });
});
