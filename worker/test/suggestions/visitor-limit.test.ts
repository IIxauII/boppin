import { describe, expect, it } from "vitest";
import { visitorAllowed } from "../../src/suggestions/visitor-limit";

const from = (ip?: string) =>
  new Request("https://boppin.test/api/v1/bops", {
    method: "POST",
    headers: ip === undefined ? {} : { "CF-Connecting-IP": ip },
  });

function binding(answer: () => Promise<RateLimitOutcome>): { binding: RateLimit; keys: string[] } {
  const keys: string[] = [];
  return { keys, binding: { limit: (options: Readonly<RateLimitOptions>) => (keys.push(options.key), answer()) } };
}

describe("a visitor's limit", () => {
  it("counts each visitor by their IP address", async () => {
    const { binding: counted, keys } = binding(() => Promise.resolve({ success: false }));
    expect(await visitorAllowed(counted, from("203.0.113.7"))).toBe(false);
    expect(keys).toEqual(["203.0.113.7"]);
  });

  it("lets a request through that Cloudflare didn't serve, without counting it", async () => {
    const { binding: counted, keys } = binding(() => Promise.resolve({ success: false }));
    expect(await visitorAllowed(counted, from())).toBe(true);
    expect(keys).toEqual([]);
  });

  it("lets every call through while the binding fails", async () => {
    const { binding: broken } = binding(() => Promise.reject(new Error("binding down")));
    expect(await visitorAllowed(broken, from("203.0.113.7"))).toBe(true);
  });
});
