import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { generate } from "../generate.ts";
import { both, files } from "./runs.ts";

describe("a text for Android", () => {
  it("fails on a % in a text for Android, which a string resource would read as a value", async () => {
    await expect(generate(await both("off", ["android"], "50% off"))).rejects.toThrow(
      "off: a % in en.json, which Android would read as a value",
    );
  });

  it("fails on a text for Android named by a word Java reserves, which can't name a string resource", async () => {
    await expect(generate(await both("new", ["android"], "New", "Neu"))).rejects.toThrow(
      "new: a word Java reserves, which can't name a string resource",
    );
    await expect(generate(await both("null", ["android"], "None", "Keiner"))).rejects.toThrow(
      "null: a word Java reserves, which can't name a string resource",
    );
    await expect(generate(await both("new", ["website"], "New", "Neu"))).resolves.toBeDefined();
  });

  it.each(["as", "fun", "in", "is", "object", "typealias", "typeof", "val", "var", "when"])(
    "fails on a text for Android named by Kotlin keyword %s",
    async (keyword) => {
      await expect(generate(await both(keyword, ["android"], "Text"))).rejects.toThrow(
        `${keyword}: a word Kotlin reserves, which can't name a string resource`,
      );
    },
  );

  it("allows a Kotlin keyword on non-Android builds", async () => {
    await expect(generate(await both("when", ["website"], "When", "Wann"))).resolves.toBeDefined();
  });

  it("escapes > and carriage returns, and only backslash-escapes leading @/? when unquoted", async () => {
    const texts = {
      greater: { builds: ["android"], text: "A > B" },
      angle: { builds: ["android"], text: "A > B\rC" },
      unquotedRef: { builds: ["android"], text: "@name" },
      quotedRef: { builds: ["android"], text: "@name  two" },
      quotedQuestion: { builds: ["android"], text: "?query\nline" },
    };
    const run = await files(texts, texts);
    await generate(run);
    const xml = await readFile(join(run.androidResources, "values/strings.xml"), "utf8");
    expect(xml).toContain('<string name="greater">A &gt; B</string>');
    expect(xml).toContain('<string name="angle">"A &gt; B\\rC"</string>');
    expect(xml).toContain('<string name="unquotedRef">\\@name</string>');
    expect(xml).toContain('<string name="quotedRef">"@name  two"</string>');
    expect(xml).toContain('<string name="quotedQuestion">"?query\\nline"</string>');
  });
});
