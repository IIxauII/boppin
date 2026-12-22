import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { generate } from "../generate.ts";
import { byCodeUnit } from "../src/text.ts";
import { files, FIXTURES, output, pair, written } from "./runs.ts";

const EXPECTED = join(FIXTURES, "expected");

describe("generate", () => {
  it("writes each build's texts: typed TypeScript for the website and the listing images, a String Catalog and a table of refusals for iOS, string resources and a table of refusals for Android, fastlane's metadata for each store, the localized Info.plist of Share boppin link, Open in boppin and Open in my music app, the Safari extension's messages, and nothing else", async () => {
    const { root, paths } = await output();
    await generate({ from: FIXTURES, ...paths });
    expect(await written(root)).toEqual(await written(EXPECTED));
  });

  it("says which files it changed, rewriting a hand edit and removing a file no build has or a store field no text fills", async () => {
    const { root, paths } = await output();
    const changed = async () =>
      (await generate({ from: FIXTURES, ...paths })).changed.map((path) => relative(root, path)).toSorted(byCodeUnit);
    expect(await changed()).toEqual(Object.keys(await written(EXPECTED)).toSorted());
    expect(await changed()).toEqual([]);
    await writeFile(join(root, "generated/website.ts"), "// edited by hand\n");
    await writeFile(paths.stringCatalog, "{}\n");
    await writeFile(paths.iosRefusals, "");
    await writeFile(join(root, "generated/android.ts"), "");
    await writeFile(join(root, "appStore/en-US/subtitle.txt"), "Every song, one link\n");
    await writeFile(join(root, "appStore/en-US/name.txt"), "boppin music");
    await writeFile(join(root, "androidResources/values-de/strings.xml"), "<resources />\n");
    await writeFile(join(root, "iosShareLink/de.lproj/InfoPlist.strings"), '"CFBundleDisplayName" = "Link teilen";\n');
    await writeFile(join(root, "iosOpen/en.lproj/InfoPlist.strings"), '"CFBundleDisplayName" = "Open";\n');
    expect(await changed()).toEqual([
      "Localizable.xcstrings",
      "RefusalTexts.swift",
      "androidResources/values-de/strings.xml",
      "appStore/en-US/name.txt",
      "appStore/en-US/subtitle.txt",
      "generated/android.ts",
      "generated/website.ts",
      "iosOpen/en.lproj/InfoPlist.strings",
      "iosShareLink/de.lproj/InfoPlist.strings",
    ]);
    expect(await written(root)).toEqual(await written(EXPECTED));
  });

  it("writes nothing when the texts fail", async () => {
    const texts = await pair({ home: "Home", gone: "Gone" }, { home: "Startseite" });
    await expect(generate(texts)).rejects.toThrow("gone: missing in de.json");
    await expect(readdir(texts.to)).rejects.toThrow("ENOENT");
  });
});

describe("a file beside the written ones", () => {
  it("leaves the other files in the metadata, resource and action folders: fastlane's images, one version's change notes and the store's settings, Android's other resources, and the action's code and Info.plist", async () => {
    const { root, paths } = await output();
    await generate({ from: FIXTURES, ...paths });
    const others = [
      "appStore/copyright.txt",
      "appStore/review_information/notes.txt",
      "appStore/de-DE/marketing_url.txt",
      "googlePlay/en-US/changelogs/42.txt",
      "googlePlay/en-US/images/phoneScreenshots/1.png",
      "androidResources/values/themes.xml",
      "androidResources/values-de/plurals.xml",
      "androidResources/xml/locales_config.xml",
      "iosShareLink/Info.plist",
      "iosShareLink/ShareLinkViewController.swift",
      "iosOpen/Info.plist",
      "iosOpen/OpenViewController.swift",
    ];
    for (const file of others) {
      await mkdir(join(root, file, ".."), { recursive: true });
      await writeFile(join(root, file), file);
    }
    expect((await generate({ from: FIXTURES, ...paths })).changed).toEqual([]);
    expect(Object.keys(await written(root))).toEqual(expect.arrayContaining(others));
  });
});

describe("a written file no text needs any more", () => {
  it("removes the String Catalog once no text names iOS", async () => {
    const texts = await pair({ home: "Home" }, { home: "Startseite" });
    await writeFile(texts.stringCatalog, "{}\n");
    expect((await generate(texts)).changed).toContain(texts.stringCatalog);
    await expect(readFile(texts.stringCatalog)).rejects.toThrow("ENOENT");
  });

  it("removes the string resources once no text names Android", async () => {
    const texts = await pair({ home: "Home" }, { home: "Startseite" });
    const strings = join(texts.androidResources, "values/strings.xml");
    await mkdir(join(strings, ".."), { recursive: true });
    await writeFile(strings, "<resources />\n");
    expect((await generate(texts)).changed).toContain(strings);
    await expect(readFile(strings)).rejects.toThrow("ENOENT");
  });

  it("removes each app's table of refusals once no refusal names its app", async () => {
    const texts = await files(
      { gone: { builds: ["website", "ios"], refusal: true, text: "Gone" } },
      { gone: { builds: ["website", "ios"], refusal: true, text: "Weg" } },
    );
    await writeFile(texts.androidRefusals, "");
    expect((await generate(texts)).changed).toEqual(expect.arrayContaining([texts.androidRefusals, texts.iosRefusals]));
    await expect(readFile(texts.androidRefusals)).rejects.toThrow("ENOENT");
    expect(await readFile(texts.iosRefusals, "utf8")).toContain('"gone": [],');
    await generate(
      await files(
        { gone: { builds: ["website", "ios"], text: "Gone" } },
        { gone: { builds: ["website", "ios"], text: "Weg" } },
      ).then((other) => ({ ...other, iosRefusals: texts.iosRefusals })),
    );
    await expect(readFile(texts.iosRefusals)).rejects.toThrow("ENOENT");
  });
});
