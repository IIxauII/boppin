import { describe, expect, it } from "vitest";
import { newShareId } from "../src";

describe("newShareId", () => {
  it("makes 8-character base62 ids that don't repeat", () => {
    const ids = new Set(Array.from({ length: 500 }, () => newShareId()));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(id).toMatch(/^[0-9A-Za-z]{8}$/u);
  });
});
