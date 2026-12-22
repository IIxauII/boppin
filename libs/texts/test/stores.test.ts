import { describe, expect, it } from "vitest";
import { generate } from "../generate.ts";
import { both, output, written } from "./runs.ts";

const keywords = (last: string) => `${"a,".repeat(49)}${last}`;

describe("a text for a store", () => {
  it("fails on a store text over its store's limit in either language, keywords counted in bytes", async () => {
    const subtitle = "One link, every music app";
    await expect(
      generate(await both("appStoreSubtitle", ["appStore"], subtitle, "Ein Link für jede Musik-App!!!!")),
    ).rejects.toThrow("appStoreSubtitle: 31 characters in de.json, over the App Store's 30 for subtitle");
    await expect(
      generate(await both("appStoreSubtitle", ["appStore"], subtitle, "Ein Link für jede Musik-App!!!")),
    ).resolves.toBeDefined();

    await expect(generate(await both("appStoreKeywords", ["appStore"], keywords("x"), keywords("hö")))).rejects.toThrow(
      "appStoreKeywords: 101 bytes in de.json, over the App Store's 100 for keywords",
    );
    await expect(
      generate(await both("appStoreKeywords", ["appStore"], keywords("x"), keywords("ö"))),
    ).resolves.toBeDefined();

    const long = "x".repeat(4001);
    await expect(generate(await both("appStoreDescription", ["appStore"], long, "kurz"))).rejects.toThrow(
      "appStoreDescription: 4001 characters in en.json, over the App Store's 4000 for description",
    );
    await expect(generate(await both("googlePlayDescription", ["googlePlay"], long, "kurz"))).rejects.toThrow(
      "googlePlayDescription: 4001 characters in en.json, over Google Play's 4000 for full_description",
    );
    await expect(generate(await both("storeReleaseNote", ["appStore", "googlePlay"], long, "kurz"))).rejects.toThrow(
      "- storeReleaseNote: 4001 characters in en.json, over the App Store's 4000 for release_notes\n- storeReleaseNote: 4001 characters in en.json, over Google Play's 500 for changelogs/default",
    );

    await expect(
      generate(await both("storeReleaseNote", ["appStore", "googlePlay"], "Fixes.", "ö".repeat(501))),
    ).rejects.toThrow("storeReleaseNote: 501 characters in de.json, over Google Play's 500 for changelogs/default");
    await expect(
      generate(await both("storeReleaseNote", ["appStore", "googlePlay"], "Fixes.", "ö".repeat(500))),
    ).resolves.toBeDefined();
  });

  it("fails on a store text that fills no field of its store's listing, or that holds a value", async () => {
    await expect(generate(await both("appStoreSubtitle", ["googlePlay"], "One link"))).rejects.toThrow(
      "appStoreSubtitle: no field of Google Play's listing, named in en.json: those are googlePlayName, googlePlayShortDescription, googlePlayDescription, storeReleaseNote",
    );
    await expect(generate(await both("appStoreSubtitle", ["appStore"], "One link for {name}"))).rejects.toThrow(
      "appStoreSubtitle: a value in en.json, which the App Store would show as it is",
    );
  });
});

describe("the real store texts", () => {
  it("fits every real store text in its store's limits", async () => {
    const { root, paths } = await output();
    await expect(generate({ from: new URL("../", import.meta.url).pathname, ...paths })).resolves.toBeDefined();
    expect(
      Object.keys(await written(root))
        .filter((file) => file.startsWith("appStore/en-US/"))
        .toSorted(),
    ).toEqual(
      ["description", "keywords", "name", "privacy_url", "release_notes", "subtitle", "support_url"].map(
        (field) => `appStore/en-US/${field}.txt`,
      ),
    );
    expect(
      Object.keys(await written(root))
        .filter((file) => file.startsWith("googlePlay/de-DE/"))
        .toSorted(),
    ).toEqual(
      ["changelogs/default", "full_description", "short_description", "title"].map(
        (field) => `googlePlay/de-DE/${field}.txt`,
      ),
    );
  });
});
