import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { generate } from "../generate.ts";
import { both, files } from "./runs.ts";

describe("a text for iOS", () => {
  it("orders the String Catalog's texts as Xcode does: case ignored, digits by number", async () => {
    const named = Object.fromEntries(
      ["step10", "songTitle", "step2", "songs"].map((key) => [key, { builds: ["ios"], text: key }]),
    );
    const texts = await files(named, named);
    await generate(texts);
    const catalog = await readFile(texts.stringCatalog, "utf8");
    expect(catalog.match(/(?<=^ {4}")\w+(?=" : \{$)/gmu)).toEqual(["songs", "songTitle", "step2", "step10"]);
  });

  it("fails on a % in a text for iOS, which the String Catalog would read as a value", async () => {
    await expect(generate(await both("off", ["ios"], "50% off"))).rejects.toThrow(
      "off: a % in en.json, which iOS would read as a value",
    );
    await expect(generate(await both("off", ["website"], "50% off"))).resolves.toBeDefined();
  });

  it("fails on a text for an action that localizes no key of its Info.plist, or that holds a value", async () => {
    await expect(generate(await both("shareTitle", ["iosShareLink"], "Share"))).rejects.toThrow(
      "shareTitle: no key of Share boppin link's Info.plist, named in en.json: those are shareBoppinLinkTitle",
    );
    await expect(generate(await both("shareBoppinLinkTitle", ["iosShareLink"], "Share {song}"))).rejects.toThrow(
      "shareBoppinLinkTitle: a value in en.json, which Share boppin link's Info.plist would show as it is",
    );
  });

  it("escapes carriage returns and tabs in InfoPlist.strings literals", async () => {
    const run = await both("shareBoppinLinkTitle", ["iosShareLink"], "Share\r\tlink");
    await generate(run);
    const strings = await readFile(join(run.iosShareLink, "en.lproj/InfoPlist.strings"), "utf8");
    expect(strings).toContain('"CFBundleDisplayName" = "Share\\r\\tlink";');
  });
});
