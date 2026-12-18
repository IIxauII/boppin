import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { byCodeUnit, generate, type Paths, type Run } from "../generate.ts";

const FIXTURES = new URL("./fixtures/", import.meta.url).pathname;
const EXPECTED = join(FIXTURES, "expected");

/** Every file under `to`, by its path from there. */
async function written(to: string): Promise<Record<string, string>> {
  const files = (await readdir(to, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => relative(to, join(entry.parentPath, entry.name)));
  return Object.fromEntries(
    await Promise.all(
      files.sort().map(async (file): Promise<[string, string]> => [file, await readFile(join(to, file), "utf8")]),
    ),
  );
}

function pathsIn(root: string): Paths {
  return {
    to: join(root, "generated"),
    stringCatalog: join(root, "Localizable.xcstrings"),
    iosRefusals: join(root, "RefusalTexts.swift"),
    androidResources: join(root, "androidResources"),
    androidRefusals: join(root, "RefusalTexts.kt"),
    appStore: join(root, "appStore"),
    googlePlay: join(root, "googlePlay"),
    iosShareLink: join(root, "iosShareLink"),
    iosOpen: join(root, "iosOpen"),
  };
}

/** Unknown, so a test can hand `generate` a file it must refuse. */
async function files(en: unknown, de: unknown): Promise<Run> {
  const from = await mkdtemp(join(tmpdir(), "texts-"));
  await writeFile(join(from, "en.json"), JSON.stringify(en));
  await writeFile(join(from, "de.json"), JSON.stringify(de));
  return { from, ...pathsIn(from) };
}

/** Every path in one folder, `root`, so the output reads as one tree beside `expected/`. */
async function output(): Promise<{ root: string; paths: Paths }> {
  const root = await mkdtemp(join(tmpdir(), "texts-"));
  return { root, paths: pathsIn(root) };
}

/** Each text for the website. */
function pair(en: Record<string, string>, de: Record<string, string>): Promise<Run> {
  const file = (texts: Record<string, string>) =>
    Object.fromEntries(Object.entries(texts).map(([key, text]) => [key, { builds: ["website"], text }]));
  return files(file(en), file(de));
}

describe("generate", () => {
  it("writes each build's texts: typed TypeScript for the website, the Worker and the listing images, a String Catalog and a table of refusals for iOS, string resources and a table of refusals for Android, fastlane's metadata for each store, the localized Info.plist of Share boppin link and Open in boppin, and nothing else", async () => {
    const { root, paths } = await output();
    await generate({ from: FIXTURES, ...paths });
    expect(await written(root)).toEqual(await written(EXPECTED));
  });

  it("says which files it changed, rewriting a hand edit and removing a file no build has or a store field no text fills", async () => {
    const { root, paths } = await output();
    const changed = async () =>
      (await generate({ from: FIXTURES, ...paths })).changed.map((path) => relative(root, path)).sort(byCodeUnit);
    expect(await changed()).toEqual(Object.keys(await written(EXPECTED)).sort());
    expect(await changed()).toEqual([]);
    await writeFile(join(root, "generated/worker.ts"), "// edited by hand\n");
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
      "generated/worker.ts",
      "iosOpen/en.lproj/InfoPlist.strings",
      "iosShareLink/de.lproj/InfoPlist.strings",
    ]);
    expect(await written(root)).toEqual(await written(EXPECTED));
  });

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
      { gone: { builds: ["worker", "ios"], refusal: true, text: "Gone" } },
      { gone: { builds: ["worker", "ios"], refusal: true, text: "Weg" } },
    );
    await writeFile(texts.androidRefusals, "");
    expect((await generate(texts)).changed).toEqual(expect.arrayContaining([texts.androidRefusals, texts.iosRefusals]));
    await expect(readFile(texts.androidRefusals)).rejects.toThrow("ENOENT");
    expect(await readFile(texts.iosRefusals, "utf8")).toContain('"gone": [],');
    await generate(
      await files(
        { gone: { builds: ["worker", "ios"], text: "Gone" } },
        { gone: { builds: ["worker", "ios"], text: "Weg" } },
      ).then((other) => ({ ...other, iosRefusals: texts.iosRefusals })),
    );
    await expect(readFile(texts.iosRefusals)).rejects.toThrow("ENOENT");
  });

  it("fails on a refusal marked in one language only, or marked other than true", async () => {
    const home = (entry: object) => ({ home: { builds: ["ios"], text: "Home", ...entry } });
    await expect(generate(await files(home({ refusal: true }), home({})))).rejects.toThrow(
      "home: a refusal in en.json only",
    );
    await expect(generate(await files(home({ refusal: false }), home({ refusal: false })))).rejects.toThrow(
      'home: not { "builds": [...], "text": "..." } in en.json, with an optional "refusal": true',
    );
  });

  it("orders the String Catalog's texts as Xcode does: case ignored, digits by number", async () => {
    const named = Object.fromEntries(
      ["step10", "songTitle", "step2", "songs"].map((key) => [key, { builds: ["ios"], text: key }]),
    );
    const texts = await files(named, named);
    await generate(texts);
    const catalog = await readFile(texts.stringCatalog, "utf8");
    // As text: `JSON.parse` gives an untyped value, and only the order in the file counts.
    expect(catalog.match(/(?<=^ {4}")\w+(?=" : \{$)/gmu)).toEqual(["songs", "songTitle", "step2", "step10"]);
  });

  it("fails on a % in a text for iOS, which the String Catalog would read as a value", async () => {
    const off = (builds: string[]) => ({ off: { builds, text: "50% off" } });
    await expect(generate(await files(off(["ios"]), off(["ios"])))).rejects.toThrow(
      "off: a % in en.json, which iOS would read as a value",
    );
    await expect(generate(await files(off(["website"]), off(["website"])))).resolves.toBeDefined();
  });

  it("fails on a % in a text for Android, which a string resource would read as a value", async () => {
    const off = { off: { builds: ["android"], text: "50% off" } };
    await expect(generate(await files(off, off))).rejects.toThrow(
      "off: a % in en.json, which Android would read as a value",
    );
  });

  it("fails on a text for Android named by a word Java reserves, which can't name a string resource", async () => {
    const named = (key: string, text: string) => ({ [key]: { builds: ["android"], text } });
    await expect(generate(await files(named("new", "New"), named("new", "Neu")))).rejects.toThrow(
      "new: a word Java reserves, which can't name a string resource",
    );
    await expect(generate(await files(named("null", "None"), named("null", "Keiner")))).rejects.toThrow(
      "null: a word Java reserves, which can't name a string resource",
    );
    await expect(
      generate(
        await files({ new: { builds: ["website"], text: "New" } }, { new: { builds: ["website"], text: "Neu" } }),
      ),
    ).resolves.toBeDefined();
  });

  it("fails on a store text over its store's limit in either language, keywords counted in bytes", async () => {
    const both = (key: string, builds: string[], en: string, de: string) =>
      files({ [key]: { builds, text: en } }, { [key]: { builds, text: de } });
    const subtitle = "One link, every music app";
    await expect(
      generate(await both("appStoreSubtitle", ["appStore"], subtitle, "Ein Link für jede Musik-App!!!!")),
    ).rejects.toThrow("appStoreSubtitle: 31 characters in de.json, over the App Store's 30 for subtitle");
    await expect(
      generate(await both("appStoreSubtitle", ["appStore"], subtitle, "Ein Link für jede Musik-App!!!")),
    ).resolves.toBeDefined();

    // 98 bytes before the last keyword: "hö" is 3 bytes in 2 characters, "ö" 2 bytes.
    const keywords = (last: string) => `${"a,".repeat(49)}${last}`;
    await expect(generate(await both("appStoreKeywords", ["appStore"], keywords("x"), keywords("hö")))).rejects.toThrow(
      "appStoreKeywords: 101 bytes in de.json, over the App Store's 100 for keywords",
    );
    await expect(
      generate(await both("appStoreKeywords", ["appStore"], keywords("x"), keywords("ö"))),
    ).resolves.toBeDefined();

    const long = "x".repeat(4001);
    await expect(generate(await both("storeDescription", ["appStore", "googlePlay"], long, "kurz"))).rejects.toThrow(
      "- storeDescription: 4001 characters in en.json, over the App Store's 4000 for description\n- storeDescription: 4001 characters in en.json, over Google Play's 4000 for full_description",
    );

    // One note for both stores keeps to the smaller limit, Play's.
    await expect(
      generate(await both("storeReleaseNote", ["appStore", "googlePlay"], "Fixes.", "ö".repeat(501))),
    ).rejects.toThrow("storeReleaseNote: 501 characters in de.json, over Google Play's 500 for changelogs/default");
    await expect(
      generate(await both("storeReleaseNote", ["appStore", "googlePlay"], "Fixes.", "ö".repeat(500))),
    ).resolves.toBeDefined();
  });

  it("fails on a store text that fills no field of its store's listing, or that holds a value", async () => {
    const same = (key: string, builds: string[], text: string) =>
      files({ [key]: { builds, text } }, { [key]: { builds, text } });
    await expect(generate(await same("appStoreSubtitle", ["googlePlay"], "One link"))).rejects.toThrow(
      "appStoreSubtitle: no field of Google Play's listing, named in en.json: those are googlePlayName, googlePlayShortDescription, storeDescription, storeReleaseNote",
    );
    await expect(generate(await same("appStoreSubtitle", ["appStore"], "One link for {name}"))).rejects.toThrow(
      "appStoreSubtitle: a value in en.json, which the App Store would show as it is",
    );
  });

  it("fails on a text for an action that localizes no key of its Info.plist, or that holds a value", async () => {
    const same = (key: string, text: string) =>
      files({ [key]: { builds: ["iosShareLink"], text } }, { [key]: { builds: ["iosShareLink"], text } });
    await expect(generate(await same("shareTitle", "Share"))).rejects.toThrow(
      "shareTitle: no key of Share boppin link's Info.plist, named in en.json: those are shareBoppinLinkTitle",
    );
    await expect(generate(await same("shareBoppinLinkTitle", "Share {song}"))).rejects.toThrow(
      "shareBoppinLinkTitle: a value in en.json, which Share boppin link's Info.plist would show as it is",
    );
  });

  it("fits every real store text in its store's limits", async () => {
    const { root, paths } = await output();
    await expect(generate({ from: new URL("../", import.meta.url).pathname, ...paths })).resolves.toBeDefined();
    expect(
      Object.keys(await written(root))
        .filter((file) => file.startsWith("appStore/en-US/"))
        .sort(),
    ).toEqual(
      ["description", "keywords", "name", "privacy_url", "release_notes", "subtitle", "support_url"].map(
        (field) => `appStore/en-US/${field}.txt`,
      ),
    );
    expect(
      Object.keys(await written(root))
        .filter((file) => file.startsWith("googlePlay/de-DE/"))
        .sort(),
    ).toEqual(
      ["changelogs/default", "full_description", "short_description", "title"].map(
        (field) => `googlePlay/de-DE/${field}.txt`,
      ),
    );
  });

  it("fails on a text missing in one language, naming it and the file it's missing from", async () => {
    await expect(generate(await pair({ home: "Home", gone: "Gone" }, { home: "Startseite" }))).rejects.toThrow(
      "gone: missing in de.json",
    );
    await expect(generate(await pair({ home: "Home" }, { home: "Startseite", gone: "Weg" }))).rejects.toThrow(
      "gone: missing in en.json",
    );
    await expect(generate(await pair({ constructor: "Builder" }, {}))).rejects.toThrow(
      "constructor: missing in de.json",
    );
  });

  it("fails on a value named in only one language, so a translation can't drop a song's title", async () => {
    await expect(generate(await pair({ playing: "{title} by {artist}" }, { playing: "{title}" }))).rejects.toThrow(
      "playing: {artist} only in en.json",
    );
    await expect(generate(await pair({ playing: "{title}" }, { playing: "{titel}" }))).rejects.toThrow(
      "playing: {title} only in en.json, {titel} only in de.json",
    );
  });

  it("fails on a text it can't place: no known build, other builds in each language, a brace that isn't a value, or no text", async () => {
    const home = (builds: string[], text = "Home") => ({ home: { builds, text } });
    await expect(generate(await files(home(["webiste"]), home(["webiste"])))).rejects.toThrow(
      'home: "webiste" in en.json is no build',
    );
    await expect(generate(await files(home([]), home([])))).rejects.toThrow("home: names no build in en.json");
    await expect(generate(await files(home(["website"]), home(["worker"])))).rejects.toThrow(
      "home: en.json and de.json name other builds",
    );
    await expect(generate(await files(home(["website"], "{ Home"), home(["website"])))).rejects.toThrow(
      "home: a { or } in en.json that isn't a value",
    );
    await expect(generate(await files(home(["website"]), { home: "Startseite" }))).rejects.toThrow(
      'home: not { "builds": [...], "text": "..." } in de.json, with an optional "refusal": true',
    );
    await expect(
      generate(
        await files(
          { "not-found": { builds: ["website"], text: "Gone" } },
          { "not-found": { builds: ["website"], text: "Weg" } },
        ),
      ),
    ).rejects.toThrow("not-found: a name of letters and digits, starting with a lowercase letter");
  });

  it("fails on a file that isn't an object of texts, rather than removing every written text", async () => {
    await expect(generate(await files([], {}))).rejects.toThrow("en.json isn't an object of texts");
    await expect(generate(await files({}, null))).rejects.toThrow("de.json isn't an object of texts");
  });

  it("lists every problem at once", async () => {
    await expect(generate(await pair({ home: "Home", gone: "Gone" }, { home: "{x}", left: "Links" }))).rejects.toThrow(
      "- home: {x} only in de.json\n- gone: missing in de.json\n- left: missing in en.json",
    );
  });

  it("writes nothing when the texts fail", async () => {
    const files = await pair({ home: "Home", gone: "Gone" }, { home: "Startseite" });
    await expect(generate(files)).rejects.toThrow("gone: missing in de.json");
    await expect(readdir(files.to)).rejects.toThrow("ENOENT");
  });
});
