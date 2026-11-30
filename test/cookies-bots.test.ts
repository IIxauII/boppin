import { describe, expect, it } from "vitest";
import { isPreviewBot } from "../src/lib/bots";
import { newShareId } from "../src/lib/ids";
import { landingDecision } from "../src/saved-app";

function savedApp(cookie: string | null): string | null {
  const request = new Request("https://boppin.test/", { headers: cookie === null ? {} : { Cookie: cookie } });
  return landingDecision(request, new URL(request.url), "paste-box").current;
}

describe("the Saved app cookie", () => {
  it.each([
    ["app=deezer", "deezer"],
    ["a=1; app=apple; b=2", "apple"],
    ["app=spotify;other=x", "spotify"],
    ["app=unknown", null],
    ["app=", null],
    ["notapp=deezer", null],
    ["xapp=deezer", null],
    ["svc=deezer", null],
    [null, null],
  ])("%j → %s", (cookie, expected) => {
    expect(savedApp(cookie)).toBe(expected);
  });
});

describe("isPreviewBot", () => {
  it("recognises every preview fetcher boppin promises to handle", () => {
    for (const name of ["facebookexternalhit", "Facebot", "Twitterbot", "WhatsApp", "TelegramBot", "Slackbot", "Discordbot", "LinkedInBot", "Applebot", "SkypeUriPreview"]) {
      expect(isPreviewBot(`Mozilla/5.0 (compatible; ${name}/1.0)`)).toBe(true);
      expect(isPreviewBot(`${name.toLowerCase()}/2.1`)).toBe(true);
    }
  });

  it("doesn't mistake an app's in-app browser for its preview fetcher", () => {
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
    expect(isPreviewBot(`${iphone} Snapchat/13.1.0.40 (like Safari/8615.1.26, panda)`)).toBe(false);
    expect(isPreviewBot(`${iphone} [Pinterest/iOS]`)).toBe(false);
    expect(isPreviewBot(`${iphone} Instagram 350.0.0 Signal Viber`)).toBe(false);
    expect(isPreviewBot("Pinterest/0.2 (+https://www.pinterest.com/bot.html)")).toBe(true);
    expect(isPreviewBot("Snap URL Preview Service; bot; snapchat; https://developers.snap.com/robots")).toBe(true);
  });

  it("treats ordinary browsers and missing user agents as people", () => {
    expect(isPreviewBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")).toBe(false);
    expect(isPreviewBot("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36")).toBe(false);
    expect(isPreviewBot(null)).toBe(false);
  });
});

describe("newShareId", () => {
  it("makes 8-character base62 ids that don't repeat", () => {
    const ids = new Set(Array.from({ length: 500 }, () => newShareId()));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(id).toMatch(/^[0-9A-Za-z]{8}$/);
  });
});
