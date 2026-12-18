import { describe, expect, it } from "vitest";
import { generate } from "../generate.ts";
import { both } from "./runs.ts";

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
});
