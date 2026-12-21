import { describe, expect, it } from "vitest";
import { isPreviewBot } from "../src/rules/bots";
import { settingsDecision } from "../src/rules/saved-music-app";

function savedMusicApp(cookie: string | null): string | null {
  const request = new Request("https://boppin.test/settings", { headers: cookie === null ? {} : { Cookie: cookie } });
  return settingsDecision(request, null).savedMusicApp;
}

describe("the Saved music app cookie", () => {
  it.each([
    ["saved-music-app=deezer", "deezer"],
    ["a=1; saved-music-app=apple; b=2", "apple"],
    ["saved-music-app=spotify;other=x", "spotify"],
    ["saved-music-app=unknown", null],
    ["saved-music-app=", null],
    ["notsaved-music-app=deezer", null],
    ["xsaved-music-app=deezer", null],
    ["svc=deezer", null],
    [null, null],
  ])("%j → %s", (cookie, expected) => {
    expect(savedMusicApp(cookie)).toBe(expected);
  });
});

describe("isPreviewBot", () => {
  it("recognises every preview fetcher boppin promises to handle", () => {
    for (const name of [
      "facebookexternalhit",
      "Facebot",
      "Twitterbot",
      "WhatsApp",
      "TelegramBot",
      "Slackbot",
      "Discordbot",
      "LinkedInBot",
      "Applebot",
      "SkypeUriPreview",
    ]) {
      expect(isPreviewBot(`Mozilla/5.0 (compatible; ${name}/1.0)`)).toBe(true);
      expect(isPreviewBot(`${name.toLowerCase()}/2.1`)).toBe(true);
    }
  });

  it("doesn't mistake a music app's in-app browser for its preview fetcher", () => {
    const iphone =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
    expect(isPreviewBot(`${iphone} Snapchat/13.1.0.40 (like Safari/8615.1.26, panda)`)).toBe(false);
    expect(isPreviewBot(`${iphone} [Pinterest/iOS]`)).toBe(false);
    expect(isPreviewBot(`${iphone} Instagram 350.0.0 Signal Viber`)).toBe(false);
    expect(isPreviewBot("Pinterest/0.2 (+https://www.pinterest.com/bot.html)")).toBe(true);
    expect(isPreviewBot("Snap URL Preview Service; bot; snapchat; https://developers.snap.com/robots")).toBe(true);
  });

  it("treats ordinary browsers and missing user agents as people", () => {
    expect(
      isPreviewBot(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      ),
    ).toBe(false);
    expect(
      isPreviewBot(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
      ),
    ).toBe(false);
    expect(isPreviewBot(null)).toBe(false);
  });
});
