import { describe, expect, it } from "vitest";
import { CATALOG } from "@boppin/catalog";
import { musicAppIcon } from "../src/components/music-app-icons";
import { readPage, the } from "./page";

describe.each(CATALOG.map((musicApp) => [musicApp.id] as const))("the catalog's %s", (id) => {
  it("has a mark", () => {
    const mark = the(readPage(musicAppIcon(id).toString()), "svg");
    expect(mark.querySelectorAll("path, circle").length).toBeGreaterThan(0);
  });
});
