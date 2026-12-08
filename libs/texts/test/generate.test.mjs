import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { generate } from "../generate.mjs";

const FIXTURES = new URL("./fixtures/", import.meta.url).pathname;
const EXPECTED = join(FIXTURES, "expected");

/** Every file under `to`, by its path from there. */
async function written(to) {
  const files = (await readdir(to, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile()).map((entry) => relative(to, join(entry.parentPath, entry.name)));
  return Object.fromEntries(await Promise.all(files.sort().map(async (file) => [file, await readFile(join(to, file), "utf8")])));
}

async function files(en, de) {
  const from = await mkdtemp(join(tmpdir(), "texts-"));
  await writeFile(join(from, "en.json"), JSON.stringify(en));
  await writeFile(join(from, "de.json"), JSON.stringify(de));
  return { from, to: join(from, "generated"), stringCatalog: join(from, "Localizable.xcstrings"), appStore: join(from, "appStore"), googlePlay: join(from, "googlePlay") };
}

/** Every file in one folder, so the output reads as one tree beside `expected/`. */
async function output() {
  const to = await mkdtemp(join(tmpdir(), "texts-"));
  return { to, stringCatalog: join(to, "Localizable.xcstrings"), appStore: join(to, "appStore"), googlePlay: join(to, "googlePlay") };
}

/** Each text for the website. */
function pair(en, de) {
  const file = (texts) => Object.fromEntries(Object.entries(texts).map(([key, text]) => [key, { builds: ["website"], text }]));
  return files(file(en), file(de));
}

describe("generate", () => {
  it("writes each build's texts: typed TypeScript for the website and the Worker, a String Catalog for iOS, fastlane's metadata for each store, and nothing else", async () => {
    const paths = await output();
    await generate({ from: FIXTURES, ...paths });
    expect(await written(paths.to)).toEqual(await written(EXPECTED));
  });

  it("says which files it changed, rewriting a hand edit and removing a file no build has", async () => {
    const paths = await output();
    const { to, stringCatalog } = paths;
    const changed = async () => (await generate({ from: FIXTURES, ...paths })).changed.map((path) => relative(to, path)).sort();
    expect(await changed()).toEqual(Object.keys(await written(EXPECTED)).sort());
    expect(await changed()).toEqual([]);
    await writeFile(join(to, "worker.ts"), "// edited by hand\n");
    await writeFile(stringCatalog, "{}\n");
    await writeFile(join(to, "android.ts"), "");
    await writeFile(join(to, "appStore/en-US/subtitle.txt"), "Every song, one link\n");
    await writeFile(join(to, "googlePlay/de-DE/video.txt"), "");
    expect(await changed()).toEqual(["Localizable.xcstrings", "android.ts", "appStore/en-US/subtitle.txt", "googlePlay/de-DE/video.txt", "worker.ts"]);
    expect(await written(to)).toEqual(await written(EXPECTED));
  });

  it("removes the String Catalog once no text names iOS", async () => {
    const texts = await pair({ home: "Home" }, { home: "Startseite" });
    await writeFile(texts.stringCatalog, "{}\n");
    expect((await generate(texts)).changed).toContain(texts.stringCatalog);
    await expect(readFile(texts.stringCatalog)).rejects.toThrow();
  });

  it("orders the String Catalog's texts as Xcode does: case ignored, digits by number", async () => {
    const texts = await files(...[0, 1].map(() => Object.fromEntries(["step10", "songTitle", "step2", "songs"].map((key) => [key, { builds: ["ios"], text: key }]))));
    await generate(texts);
    expect(Object.keys(JSON.parse(await readFile(texts.stringCatalog, "utf8")).strings)).toEqual(["songs", "songTitle", "step2", "step10"]);
  });

  it("fails on a % in a text for iOS, which the String Catalog would read as a value", async () => {
    const off = (builds) => ({ off: { builds, text: "50% off" } });
    await expect(generate(await files(off(["ios"]), off(["ios"])))).rejects.toThrow("off: a % in en.json, which iOS would read as a value");
    await expect(generate(await files(off(["website"]), off(["website"])))).resolves.toBeDefined();
  });

  it("fails on a store text over its store's limit in either language, keywords counted in bytes", async () => {
    const both = (key, builds, en, de) => files({ [key]: { builds, text: en } }, { [key]: { builds, text: de } });
    const subtitle = "One link, every music app";
    await expect(generate(await both("appStoreSubtitle", ["appStore"], subtitle, "Ein Link für jede Musik-App!!!!"))).rejects.toThrow(
      "appStoreSubtitle: 31 characters in de.json, over the App Store's 30 for subtitle",
    );
    await expect(generate(await both("appStoreSubtitle", ["appStore"], subtitle, "Ein Link für jede Musik-App!!!"))).resolves.toBeDefined();

    // 98 bytes before the last keyword: "hö" is 3 bytes in 2 characters, "ö" 2 bytes.
    const keywords = (last) => `${"a,".repeat(49)}${last}`;
    await expect(generate(await both("appStoreKeywords", ["appStore"], keywords("x"), keywords("hö")))).rejects.toThrow(
      "appStoreKeywords: 101 bytes in de.json, over the App Store's 100 for keywords",
    );
    await expect(generate(await both("appStoreKeywords", ["appStore"], keywords("x"), keywords("ö")))).resolves.toBeDefined();

    const long = "x".repeat(4001);
    await expect(generate(await both("storeDescription", ["appStore", "googlePlay"], long, "kurz"))).rejects.toThrow(
      "- storeDescription: 4001 characters in en.json, over the App Store's 4000 for description\n- storeDescription: 4001 characters in en.json, over Google Play's 4000 for full_description",
    );
  });

  it("fails on a store text that fills no field of its store's listing, or that holds a value", async () => {
    const both = (key, builds, text) => files({ [key]: { builds, text } }, { [key]: { builds, text } });
    await expect(generate(await both("appStoreSubtitle", ["googlePlay"], "One link"))).rejects.toThrow(
      "appStoreSubtitle: no field of Google Play's listing, named in en.json: those are googlePlayName, googlePlayShortDescription, storeDescription",
    );
    await expect(generate(await both("appStoreSubtitle", ["appStore"], "One link for {name}"))).rejects.toThrow(
      "appStoreSubtitle: a value in en.json, which the App Store would show as it is",
    );
  });

  it("fits every real store text in its store's limits", async () => {
    const real = await output();
    await expect(generate({ from: new URL("../", import.meta.url).pathname, ...real })).resolves.toBeDefined();
    expect(Object.keys(await written(real.to)).filter((file) => file.startsWith("appStore/en-US/")).sort()).toEqual(
      ["description", "keywords", "name", "privacy_url", "promotional_text", "subtitle", "support_url"].map((field) => `appStore/en-US/${field}.txt`),
    );
  });

  it("fails on a text missing in one language, naming it and the file it's missing from", async () => {
    await expect(generate(await pair({ home: "Home", gone: "Gone" }, { home: "Startseite" }))).rejects.toThrow("gone: missing in de.json");
    await expect(generate(await pair({ home: "Home" }, { home: "Startseite", gone: "Weg" }))).rejects.toThrow("gone: missing in en.json");
    await expect(generate(await pair({ constructor: "Builder" }, {}))).rejects.toThrow("constructor: missing in de.json");
  });

  it("fails on a value named in only one language, so a translation can't drop a song's title", async () => {
    await expect(generate(await pair({ playing: "{title} by {artist}" }, { playing: "{title}" }))).rejects.toThrow("playing: {artist} only in en.json");
    await expect(generate(await pair({ playing: "{title}" }, { playing: "{titel}" }))).rejects.toThrow("playing: {title} only in en.json, {titel} only in de.json");
  });

  it("fails on a text it can't place: no known build, other builds in each language, a brace that isn't a value, or no text", async () => {
    const home = (builds, text = "Home") => ({ home: { builds, text } });
    await expect(generate(await files(home(["webiste"]), home(["webiste"])))).rejects.toThrow('home: "webiste" in en.json is no build');
    await expect(generate(await files(home([]), home([])))).rejects.toThrow("home: names no build in en.json");
    await expect(generate(await files(home(["website"]), home(["worker"])))).rejects.toThrow("home: en.json and de.json name other builds");
    await expect(generate(await files(home(["website"], "{ Home"), home(["website"])))).rejects.toThrow("home: a { or } in en.json that isn't a value");
    await expect(generate(await files(home(["website"]), { home: "Startseite" }))).rejects.toThrow('home: not { "builds": [...], "text": "..." } in de.json');
    await expect(generate(await files({ "not-found": { builds: ["website"], text: "Gone" } }, { "not-found": { builds: ["website"], text: "Weg" } }))).rejects.toThrow(
      "not-found: a name of letters and digits, starting with a lowercase letter",
    );
  });

  it("lists every problem at once", async () => {
    await expect(generate(await pair({ home: "Home", gone: "Gone" }, { home: "{x}", left: "Links" }))).rejects.toThrow(
      "- home: {x} only in de.json\n- gone: missing in de.json\n- left: missing in en.json",
    );
  });

  it("writes nothing when the texts fail", async () => {
    const files = await pair({ home: "Home", gone: "Gone" }, { home: "Startseite" });
    await expect(generate(files)).rejects.toThrow();
    await expect(readdir(files.to)).rejects.toThrow();
  });
});
