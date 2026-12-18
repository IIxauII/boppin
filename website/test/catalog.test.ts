import { describe, expect, it } from "vitest";
import { CATALOG } from "@boppin/catalog";
import { musicAppIcon } from "../src/music-app-icons";
import { MUSIC_APP_ID_PATTERN } from "../src/bop-page-rules";

// What one music app is lives in several places, and the compiler checks only some of them. This walks
// every Catalog entry through the pages'; the Worker's tests walk it through the Worker's, and
// `mise run page-checks` does the same on the page itself.
describe.each(CATALOG.map((musicApp) => [musicApp.id] as const))("the catalog's %s", (id) => {
  it("has a mark", () => {
    expect(String(musicAppIcon(id))).toMatch(/<svg[^>]*>.*<(path|circle)/u);
  });

  // The page puts the id into a selector, so it swaps no link in for an id its check refuses.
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
