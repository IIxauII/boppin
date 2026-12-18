import { describe, expect, it } from "vitest";
import { CATALOG } from "@boppin/catalog";
import { musicAppIcon } from "../src/music-app-icons";
import { MUSIC_APP_ID_PATTERN } from "../src/bop-page-rules";

describe.each(CATALOG.map((musicApp) => [musicApp.id] as const))("the catalog's %s", (id) => {
  it("has a mark", () => {
    expect(musicAppIcon(id).value).toMatch(/<svg[^>]*>.*<(path|circle)/u);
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
