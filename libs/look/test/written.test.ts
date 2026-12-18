import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REPO } from "../scripts/common.ts";
import { lookFiles } from "../scripts/files.ts";
import { holdsImage, type PngImage } from "../scripts/png.ts";

function expectHeld(onDisk: Buffer, content: string | PngImage): void {
  if (typeof content === "string") expect(onDisk.toString("utf8")).toBe(content);
  else expect(holdsImage(onDisk, content)).toBe(true);
}

// This is what makes `mise run check` fail on a written file the script hasn't written anew.
describe("each build holds the look as src/look.ts has it (mise run //libs/look:write writes it)", () => {
  for (const [path, content] of lookFiles()) {
    it(path, () => {
      expectHeld(readFileSync(new URL(path, REPO)), content);
    });
  }
});
