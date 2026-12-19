import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answerTypeFiles } from "../answer-types.ts";

describe("each boppin app holds the answers' types as the schemas have them (mise run //tools:answer-types writes them)", async () => {
  it.each([...(await answerTypeFiles())])("%s", (path, types) => {
    expect(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")).toBe(types);
  });
});
