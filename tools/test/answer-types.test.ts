import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answerTypeFiles, fromFirstLine } from "../answer-types.ts";

describe("each boppin app holds the answers' types as the schemas have them (mise run //tools:answer-types writes them)", async () => {
  it.each([...(await answerTypeFiles())])("%s", (path, types) => {
    expect(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")).toBe(types);
  });
});

describe("slicing quicktype output from its first line", () => {
  it("drops lines before firstLine and throws when firstLine is absent", () => {
    expect(fromFirstLine(["// header", "import Foundation", "struct Sent {}"], "import Foundation", "swift")).toBe(
      "import Foundation\nstruct Sent {}",
    );
    expect(() => fromFirstLine(["// header", "struct Sent {}"], "import Foundation", "swift")).toThrow(
      /No "import Foundation" in quicktype's swift output/u,
    );
  });
});
