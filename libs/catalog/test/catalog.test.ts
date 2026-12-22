import { describe, expect, it } from "vitest";
import { CATALOG, httpsOn, MARKS } from "../src";

describe.each(CATALOG.map((musicApp) => [musicApp.id] as const))("the catalog's %s", (id) => {
  it("has a mark", () => {
    expect(MARKS[id].body).toMatch(/<(path|circle)/u);
  });
});

it("a wildcard host sits beside a fixed host in one list", () => {
  const hosts = ["bandcamp.com", "*.bandcamp.com"];
  expect(httpsOn("https://bandcamp.com/discover", hosts)).toBe(true);
  expect(httpsOn("https://artist.bandcamp.com/track/a-song", hosts)).toBe(true);
});
