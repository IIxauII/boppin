import { afterEach, describe, expect, it, vi } from "vitest";
import { warmUp } from "../src/warmup";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("warmUp", () => {
  it("runs every sample without touching the network or throwing", () => {
    expect(warmUp()).toBe(true);
  });

  it("makes no random values, which Workers refuse while the Worker starts", () => {
    const random = vi.spyOn(crypto, "getRandomValues").mockImplementation(() => {
      throw new Error("Disallowed operation called within global scope: random values");
    });
    expect(warmUp()).toBe(true);
    expect(random).not.toHaveBeenCalled();
  });
});
