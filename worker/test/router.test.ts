import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { BopAnswer } from "@boppin/bop";
import { bodyData, pageOf } from "@boppin/website/test/page";
import { visitorOf } from "../src/web/request";
import { resetBops } from "./bops";
import { appleHeld, recordedFetcher, testRouter } from "./helpers";
import { linesDrained } from "./lines";
import { SPOTIFY_LINK } from "./song-links";
import { setup, paste } from "./router-setup";

beforeEach(resetBops);

describe("www", () => {
  it("redirects every www address to the bare domain, keeping path and query", async () => {
    const router = testRouter(recordedFetcher({}).fetch);
    const visit = (url: string, init?: RequestInit) =>
      router.fetch(new Request(url, init), env, createExecutionContext());

    const page = await visit("https://www.boppin.test/s/Ab3dE9xZ?show=1");
    expect(page.status).toBe(308);
    expect(page.headers.get("Location")).toBe("https://boppin.test/s/Ab3dE9xZ?show=1");
    expect((await visit("https://www.boppin.test/")).headers.get("Location")).toBe("https://boppin.test/");

    const post = await visit("https://www.boppin.test/api/v1/bops", {
      method: "POST",
      body: '{"text":"x"}',
      headers: { "Content-Type": "application/json" },
    });
    expect(post.status).toBe(308);
    expect(post.headers.get("Location")).toBe("https://boppin.test/api/v1/bops");
  });
});

describe("the addresses a bop page's data names", () => {
  it("take the page's socket, and give the links the paste's look found", async () => {
    const apple = appleHeld();
    const { request, settled } = setup(apple.fetch);
    const id = await paste(request, SPOTIFY_LINK);
    const data = bodyData(await pageOf(await request(`/s/${id}`)));

    const live = await request(data.live!, { headers: { Upgrade: "websocket" } });
    expect(live.status).toBe(101);
    live.webSocket?.accept();
    live.webSocket?.close();

    apple.release();
    await settled();
    await linesDrained();
    const { bop } = await (await request(data.bop!)).json<BopAnswer>();
    expect(bop.musicApps.filter((musicApp) => musicApp.real).map((musicApp) => musicApp.id)).toContain("apple");
  });
});

const fromIp = (ip?: string) =>
  visitorOf(new Request("https://boppin.test/", ip === undefined ? {} : { headers: { "CF-Connecting-IP": ip } }));

describe("visitorOf", () => {
  it("normalizes IPv6 addresses sharing a /64 prefix to the same key, keeping distinct /64 prefixes separate", () => {
    expect(fromIp("2001:db8:85a3:0:0:8a2e:370:7334")).toBe("2001:0db8:85a3:0000/64");
    expect(fromIp("2001:0DB8:85A3::1")).toBe("2001:0db8:85a3:0000/64");
    expect(fromIp("2001:db8:85a3::ffff:ffff:ffff:ffff")).toBe("2001:0db8:85a3:0000/64");
    expect(fromIp("2001:db8:85a3:1::1")).toBe("2001:0db8:85a3:0001/64");
    expect(fromIp("fe80::1%eth0")).toBe("fe80:0000:0000:0000/64");
  });

  it("preserves IPv4 addresses and extracts IPv4 from IPv4-mapped IPv6 addresses so distinct users stay distinct", () => {
    expect(fromIp("203.0.113.42")).toBe("203.0.113.42");
    expect(fromIp("::ffff:203.0.113.42")).toBe("203.0.113.42");
    expect(fromIp("::ffff:cb00:712a")).toBe("203.0.113.42");
    expect(fromIp("0:0:0:0:0:ffff:203.0.113.42")).toBe("203.0.113.42");
    expect(fromIp("::ffff:203.0.113.43")).toBe("203.0.113.43");
    expect(fromIp("::ffff:10.0.0.1")).toBe("10.0.0.1");
  });

  it("returns null without CF-Connecting-IP and keeps malformed values without throwing", () => {
    expect(fromIp()).toBeNull();
    expect(fromIp("2001:db8::1::2")).toBe("2001:db8::1::2");
    expect(fromIp("::ffff:999.0.0.1")).toBe("::ffff:999.0.0.1");
  });
});
