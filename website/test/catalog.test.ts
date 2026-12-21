import { describe, expect, it } from "vitest";
import { CATALOG } from "@boppin/catalog";
import { musicAppIcon } from "../src/components/music-app-icons";
import { MUSIC_APP_ID_PATTERN } from "../src/rules/bop-page-rules";
import { readPage, the } from "./page";

describe.each(CATALOG.map((musicApp) => [musicApp.id] as const))("the catalog's %s", (id) => {
  it("has a mark", () => {
    const mark = the(readPage(musicAppIcon(id).value), "svg");
    expect(mark.querySelectorAll("path, circle").length).toBeGreaterThan(0);
  });

  it("has an id the bop page's script accepts", () => {
    expect(id).toMatch(MUSIC_APP_ID_PATTERN);
  });
});

describe("the bop page script's music app id check", () => {
  it.each(["spotify", "qq-music", "music163"])("accepts %s", (id) => {
    expect(id).toMatch(MUSIC_APP_ID_PATTERN);
  });

  it.each(['apple"]', "apple music", "Apple", "", "a.b"])("refuses %j", (id) => {
    expect(id).not.toMatch(MUSIC_APP_ID_PATTERN);
  });
});
