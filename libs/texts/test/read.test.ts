import { describe, expect, it } from "vitest";
import { generate } from "../generate.ts";
import { both, files, pair } from "./runs.ts";

const home = (entry: object = {}) => ({ home: { builds: ["website"], text: "Home", ...entry } });

describe("en.json and de.json side by side", () => {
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

  it("fails on a refusal marked in one language only, or marked other than true", async () => {
    await expect(generate(await files(home({ refusal: true }), home()))).rejects.toThrow(
      "home: a refusal in en.json only",
    );
    await expect(generate(await files(home({ refusal: false }), home({ refusal: false })))).rejects.toThrow(
      'home: not { "builds": [...], "text": "..." } in en.json, with an optional "refusal": true',
    );
  });
});

describe("a texts file", () => {
  it("fails on a text it can't place: no known build, other builds in each language, a brace that isn't a value, or no text", async () => {
    await expect(generate(await files(home({ builds: ["webiste"] }), home({ builds: ["webiste"] })))).rejects.toThrow(
      'home: "webiste" in en.json is no build',
    );
    await expect(generate(await files(home({ builds: [] }), home({ builds: [] })))).rejects.toThrow(
      "home: names no build in en.json",
    );
    await expect(generate(await files(home(), home({ builds: ["ios"] })))).rejects.toThrow(
      "home: en.json and de.json name other builds",
    );
    await expect(generate(await files(home({ text: "{ Home" }), home()))).rejects.toThrow(
      "home: a { or } in en.json that isn't a value",
    );
    await expect(generate(await files(home(), { home: "Startseite" }))).rejects.toThrow(
      'home: not { "builds": [...], "text": "..." } in de.json, with an optional "refusal": true',
    );
    await expect(generate(await both("not-found", ["website"], "Gone", "Weg"))).rejects.toThrow(
      "not-found: a name of letters and digits, starting with a lowercase letter",
    );
  });

  it("fails on a value or a $ in a text of the Safari extension's, whose messages would drop it", async () => {
    for (const text of ["Opens {song}", "Costs $1"])
      await expect(generate(await both("cost", ["iosSafariExtension"], text))).rejects.toThrow(
        "cost: a value or a $ in en.json",
      );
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
});
