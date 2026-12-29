import { describe, expect, it } from "vitest";
import { ThrottleGate } from "../../src/http/throttle-gate";
import { sharedCache } from "../helpers";

describe("ThrottleGate", () => {
  it("writes an integer max-age header to the shared cache using Math.ceil", async () => {
    const { cache, stored } = sharedCache();
    const gate = new ThrottleGate("https://boppin.internal/gate", () => cache);

    await gate.close(1000, 1.2);
    expect(stored.get("https://boppin.internal/gate")?.headers.get("Cache-Control")).toBe("max-age=2");

    await gate.close(2000, 30);
    expect(stored.get("https://boppin.internal/gate")?.headers.get("Cache-Control")).toBe("max-age=30");
  });
});
