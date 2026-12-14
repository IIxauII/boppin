import { describe, expect, it } from "vitest";
import { STORE_LISTINGS, type StoreListing } from "../src/contact";
import { inAskedFormat } from "../src/layout";
import { settingsPage } from "../src/settings";

const ORIGIN = "https://boppin.test";

const USER_AGENTS = {
  "Safari on an iPhone":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  "Chrome on an iPhone":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/137.0.7151.79 Mobile/15E148 Safari/604.1",
  "an in-app browser on an iPhone":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22F76 Instagram 385.0.0.25.84 (iPhone15,3; iOS 18_5; en_US; en; scale=3.00; 1290x2796; 731826390)",
  "Safari on an iPad calling itself a Mac":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  "an iPad naming itself":
    "Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  "Chrome on Android":
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36",
  "Samsung Internet on Android":
    "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36",
  "an Android tablet":
    "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36",
  "Chrome on a computer":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36",
  "Firefox on a computer": "Mozilla/5.0 (X11; Linux x86_64; rv:139.0) Gecko/20100101 Firefox/139.0",
  "Safari on a Mac":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  "no user agent": null,
} as const;

const ONE_PUBLIC: readonly StoreListing[] = STORE_LISTINGS;
const TWO_PUBLIC: readonly StoreListing[] = STORE_LISTINGS.map((listing) => ({ ...listing, public: true }));

async function markdown(userAgent: string | null, listings: readonly StoreListing[], language = "en"): Promise<string> {
  const headers = new Headers({ Accept: "text/markdown", "Accept-Language": language });
  if (userAgent !== null) headers.set("User-Agent", userAgent);
  const request = new Request(`${ORIGIN}/settings`, { headers });
  return inAskedFormat(request, settingsPage(request, listings)).text();
}

describe("the Settings page's markdown", () => {
  describe.each(Object.entries(USER_AGENTS))("for %s", (_, userAgent) => {
    it("lists the App Store, while it is the one public store listing, after Source code", async () => {
      expect(await markdown(userAgent, ONE_PUBLIC)).toMatch(
        /\[Source code\]\(https:\/\/github\.com\/IIxauII\/boppin\)\n\n## boppin for iPhone\n\n- \[App Store\]\(https:\/\/apps\.apple\.com\/app\/id6841894901\)\n$/,
      );
    });

    it("lists both store listings once Google Play's is public, the App Store first", async () => {
      expect(await markdown(userAgent, TWO_PUBLIC)).toMatch(
        /\[Source code\]\(https:\/\/github\.com\/IIxauII\/boppin\)\n\n## boppin for iPhone and Android\n\n- \[App Store\]\(https:\/\/apps\.apple\.com\/app\/id6841894901\)\n- \[Google Play\]\(https:\/\/play\.google\.com\/store\/apps\/details\?id=de\.boppin\)\n$/,
      );
    });
  });

  it("stays English, English addresses included, for a German reader", async () => {
    const text = await markdown(USER_AGENTS["Chrome on a computer"], TWO_PUBLIC, "de");
    expect(text).toContain("## boppin for iPhone and Android");
    expect(text).toContain("- [App Store](https://apps.apple.com/app/id6841894901)");
  });

  it("lists no store when no listing is public", async () => {
    const text = await markdown(USER_AGENTS["Chrome on a computer"], STORE_LISTINGS.map((listing) => ({ ...listing, public: false })));
    expect(text).toMatch(/\[Source code\]\(https:\/\/github\.com\/IIxauII\/boppin\)\n$/);
  });
});

describe("the store listings", () => {
  it("are the App Store, public, then Google Play, not public yet", () => {
    expect(STORE_LISTINGS.map(({ name, phone, public: isPublic }) => ({ name, phone, public: isPublic }))).toEqual([
      { name: "App Store", phone: "iPhone", public: true },
      { name: "Google Play", phone: "Android", public: false },
    ]);
  });

  it("send a German reader to Apple's German page and Google Play's one address", () => {
    expect(STORE_LISTINGS.map((listing) => listing.url.de)).toEqual([
      "https://apps.apple.com/de/app/id6841894901",
      "https://play.google.com/store/apps/details?id=de.boppin",
    ]);
  });
});
