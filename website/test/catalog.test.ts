import { describe, expect, it } from "vitest";
import { CATALOG } from "@boppin/catalog";
import { appIcon } from "../src/app-icons";
import { APP_ID_PATTERN } from "../src/share";

// What one App is lives in several places, and the compiler checks only some of them. This walks
// every Catalog entry through the pages'; the Worker's tests walk it through the Worker's, and
// `mise run page-checks` does the same on the page itself.
describe.each(CATALOG.map((app) => [app.id] as const))("the catalog's %s", (id) => {
  it("has a mark", () => {
    expect(String(appIcon(id))).toMatch(/<svg[^>]*>.*<(path|circle)/);
  });

  // The page puts the id into a selector, so it swaps no link in for an id its check refuses.
  it("has an id the share page's script accepts", () => {
    expect(id).toMatch(APP_ID_PATTERN);
  });
});

describe("the share page script's App id check", () => {
  it.each(["spotify", "qq-music", "music163"])("accepts %s", (id) => {
    expect(id).toMatch(APP_ID_PATTERN);
  });

  it.each(['apple"]', "apple music", "Apple", "", "a.b"])("refuses %j", (id) => {
    expect(id).not.toMatch(APP_ID_PATTERN);
  });
});
