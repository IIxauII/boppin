import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { BopAnswer } from "@boppin/bop";
import { bodyData, pageOf } from "@boppin/website/test/page";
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
