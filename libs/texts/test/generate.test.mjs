import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";
import { generate } from "../generate.mjs";

const FIXTURES = new URL("./fixtures/", import.meta.url).pathname;
const EXPECTED = join(FIXTURES, "expected");

async function written(to) {
  const files = (await readdir(to)).sort();
  return Object.fromEntries(await Promise.all(files.map(async (file) => [file, await readFile(join(to, file), "utf8")])));
}

async function files(en, de) {
  const from = await mkdtemp(join(tmpdir(), "texts-"));
  await writeFile(join(from, "en.json"), JSON.stringify(en));
  await writeFile(join(from, "de.json"), JSON.stringify(de));
  return { from, to: join(from, "generated"), stringCatalog: join(from, "Localizable.xcstrings") };
}

/** Every file in one folder, so the output reads as one tree beside `expected/`. */
async function output() {
  const to = await mkdtemp(join(tmpdir(), "texts-"));
  return { to, stringCatalog: join(to, "Localizable.xcstrings") };
}

/** Each text for the website. */
function pair(en, de) {
  const file = (texts) => Object.fromEntries(Object.entries(texts).map(([key, text]) => [key, { builds: ["website"], text }]));
  return files(file(en), file(de));
}

describe("generate", () => {
  it("writes each build's texts: typed TypeScript for the website and the Worker, a String Catalog for iOS, and nothing else", async () => {
    const { to, stringCatalog } = await output();
    await generate({ from: FIXTURES, to, stringCatalog });
    expect(await written(to)).toEqual(await written(EXPECTED));
  });

  it("says which files it changed, rewriting a hand edit and removing a file no build has", async () => {
    const { to, stringCatalog } = await output();
    const changed = async () => (await generate({ from: FIXTURES, to, stringCatalog })).changed.map((path) => basename(path)).sort();
    expect(await changed()).toEqual(["Localizable.xcstrings", "website.ts", "worker.ts"]);
    expect(await changed()).toEqual([]);
    await writeFile(join(to, "worker.ts"), "// edited by hand\n");
    await writeFile(stringCatalog, "{}\n");
    await writeFile(join(to, "android.ts"), "");
    expect(await changed()).toEqual(["Localizable.xcstrings", "android.ts", "worker.ts"]);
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
