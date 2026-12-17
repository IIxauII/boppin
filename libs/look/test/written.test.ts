import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REPO } from "../scripts/common.ts";
import { lookFiles } from "../scripts/files.ts";
import { holdsImage } from "../scripts/png.ts";

// This is what makes `mise run check` fail on a written file the script hasn't written anew.
describe("each build holds the look as src/look.ts has it (mise run //libs/look:write writes it)", () => {
  for (const [path, content] of lookFiles()) {
    it(path, () => {
      const onDisk = readFileSync(new URL(path, REPO));
      if (typeof content === "string") {
        expect(onDisk.toString("utf8")).toBe(content);
      } else {
        expect(holdsImage(onDisk, content)).toBe(true);
      }
    });
  }
});
