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

const GROUP = "https://groups.google.com/g/bopping-test";
const OPT_IN = "https://play.google.com/apps/testing/de.boppin";
const ONE_PUBLIC: readonly StoreListing[] = STORE_LISTINGS;
const NONE_SHOWN: readonly StoreListing[] = STORE_LISTINGS.map(({ name, phone, url }) => ({ name, phone, url, public: false }));
const TWO_PUBLIC: readonly StoreListing[] = STORE_LISTINGS.map((listing) => ({ ...listing, public: true }));

async function markdown(userAgent: string | null, listings: readonly StoreListing[], language = "en"): Promise<string> {
  const headers = new Headers({ Accept: "text/markdown", "Accept-Language": language });
  if (userAgent !== null) headers.set("User-Agent", userAgent);
  const request = new Request(`${ORIGIN}/settings`, { headers });
  return inAskedFormat(request, settingsPage(request, listings)).text();
}

describe("the Settings page's markdown", () => {
  describe.each(Object.entries(USER_AGENTS))("for %s", (_, userAgent) => {
    it("lists the App Store, while it is the one public store listing, then Google Play's test and its two steps, after Source code", async () => {
      expect((await markdown(userAgent, ONE_PUBLIC)).split("[Source code](https://github.com/IIxauII/boppin)\n\n")[1]).toBe(
        "## boppin for iPhone and Android\n\n- [App Store](https://apps.apple.com/app/id6841894901)\n" +
          `- [Google Play (test)](${GROUP}): For the Android test, join the group first, then [become a tester on Google Play](${OPT_IN}).\n`,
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

  it("lists no store when no listing is public or in a test", async () => {
    const text = await markdown(USER_AGENTS["Chrome on a computer"], NONE_SHOWN);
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

  it("give Google Play, while it isn't public, a test: the Google Group first, then Play's opt-in page", () => {
    expect(STORE_LISTINGS.map((listing) => listing.test)).toEqual([undefined, { group: GROUP, optIn: OPT_IN }]);
  });

  it("send a German reader to Apple's German page and Google Play's one address", () => {
    expect(STORE_LISTINGS.map((listing) => listing.url.de)).toEqual([
      "https://apps.apple.com/de/app/id6841894901",
      "https://play.google.com/store/apps/details?id=de.boppin",
    ]);
  });
});

const APP_STORE = { en: "https://apps.apple.com/app/id6841894901", de: "https://apps.apple.com/de/app/id6841894901" };
const GOOGLE_PLAY = "https://play.google.com/store/apps/details?id=de.boppin";
type Card = { title: string; line: string; buttons: [string, string][]; testSteps: [string, string, string][] } | null;
const LINE = { en: "Share a song straight from your music app.", de: "Teile einen Song direkt aus deiner Musik-App." };
const TEST_BUTTON = { en: "Google Play (test)", de: "Google Play (Test)" };
const TEST_STEPS = {
  en: ["For the Android test, join the group first, then", "become a tester on Google Play", OPT_IN],
  de: ["Für den Android-Test tritt zuerst der Gruppe bei und", "melde dich dann bei Google Play als Tester an", OPT_IN],
} satisfies Record<string, [string, string, string]>;
const iPhoneCard = (language: "en" | "de"): Card => ({
  title: language === "en" ? "boppin for iPhone" : "boppin für iPhone",
  line: LINE[language],
  buttons: [["App Store", APP_STORE[language]]],
  testSteps: [],
});
const androidCard = (language: "en" | "de"): Card => ({
  title: language === "en" ? "boppin for Android" : "boppin für Android",
  line: LINE[language],
  buttons: [["Google Play", GOOGLE_PLAY]],
  testSteps: [],
});
const androidTestCard = (language: "en" | "de"): Card => ({
  ...androidCard(language)!,
  buttons: [[TEST_BUTTON[language], GROUP]],
  testSteps: [TEST_STEPS[language]],
});
const bothCard = (language: "en" | "de"): Card => ({
  title: language === "en" ? "boppin for iPhone and Android" : "boppin für iPhone und Android",
  line: LINE[language],
  buttons: [
    ["App Store", APP_STORE[language]],
    ["Google Play", GOOGLE_PLAY],
  ],
  testSteps: [],
});
const bothTestCard = (language: "en" | "de"): Card => ({
  ...bothCard(language)!,
  buttons: [
    ["App Store", APP_STORE[language]],
    [TEST_BUTTON[language], GROUP],
  ],
  testSteps: [TEST_STEPS[language]],
});

const READERS: { reader: keyof typeof USER_AGENTS; language: "en" | "de"; onePublic: Card; twoPublic: Card }[] = [
  { reader: "Safari on an iPhone", language: "en", onePublic: iPhoneCard("en"), twoPublic: iPhoneCard("en") },
  { reader: "Chrome on an iPhone", language: "de", onePublic: iPhoneCard("de"), twoPublic: iPhoneCard("de") },
  { reader: "an in-app browser on an iPhone", language: "en", onePublic: iPhoneCard("en"), twoPublic: iPhoneCard("en") },
  { reader: "an iPad naming itself", language: "de", onePublic: iPhoneCard("de"), twoPublic: iPhoneCard("de") },
  { reader: "Safari on an iPad calling itself a Mac", language: "en", onePublic: bothTestCard("en"), twoPublic: bothCard("en") },
  { reader: "Chrome on Android", language: "en", onePublic: androidTestCard("en"), twoPublic: androidCard("en") },
  { reader: "Samsung Internet on Android", language: "de", onePublic: androidTestCard("de"), twoPublic: androidCard("de") },
  { reader: "an Android tablet", language: "en", onePublic: androidTestCard("en"), twoPublic: androidCard("en") },
  { reader: "Chrome on a computer", language: "de", onePublic: bothTestCard("de"), twoPublic: bothCard("de") },
  { reader: "Firefox on a computer", language: "en", onePublic: bothTestCard("en"), twoPublic: bothCard("en") },
  { reader: "Safari on a Mac", language: "de", onePublic: bothTestCard("de"), twoPublic: bothCard("de") },
  { reader: "no user agent", language: "en", onePublic: bothTestCard("en"), twoPublic: bothCard("en") },
];

function visit(userAgent: string | null, language: string, listings: readonly StoreListing[]): Response {
  const headers = new Headers({ "Accept-Language": language });
  if (userAgent !== null) headers.set("User-Agent", userAgent);
  return settingsPage(new Request(`${ORIGIN}/settings`, { headers }), listings);
}

/** The card as a reader gets it from the page's HTML, and whether it is last, under Source code. */
function cardIn(html: string): { card: Card; last: boolean } {
  const found = /<section class="app-card">([\s\S]*?)<\/section>\s*<\/main>/.exec(html);
  if (found === null) {
    expect(html).not.toContain(`<section class="app-card"`);
    return { card: null, last: false };
  }
  const inside = found[1]!;
  const card = {
    title: /<h2>([^<]*)<\/h2>/.exec(inside)?.[1] ?? "",
    line: /<p>([^<]*)<\/p>/.exec(inside)?.[1] ?? "",
    buttons: [...inside.matchAll(/<a class="btn primary" href="([^"]*)">([^<]*)<svg[^>]*class="leaves"/g)].map(([, href, name]) => [name!, href!] as [string, string]),
    testSteps: [...inside.matchAll(/<p class="test-steps">([^<]*) <a href="([^"]*)">([^<]*)<\/a>\.<\/p>/g)].map(([, first, href, then]) => [first!, then!, href!] as [string, string, string]),
  };
  return { card, last: html.lastIndexOf("https://github.com/IIxauII/boppin") < found.index };
}

describe("the Settings page's card for the boppin app", () => {
  describe.each(READERS)("for $reader, in $language", ({ reader, language, onePublic, twoPublic }) => {
    it.each([
      ["only the App Store public, Google Play in a test", ONE_PUBLIC, onePublic],
      ["both stores public", TWO_PUBLIC, twoPublic],
    ] as const)("with %s, shows the card due, last under Source code, and varies on the user agent", async (_, listings, due) => {
      const response = visit(USER_AGENTS[reader], language, listings);
      expect(response.headers.get("Vary")).toBe("Accept, Accept-Language, User-Agent");
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      const { card, last } = cardIn(await response.text());
      expect(card).toEqual(due);
      if (due !== null) expect(last).toBe(true);
    });
  });

  it("shows the boppin app's icon, served from boppin.de", async () => {
    expect(await visit(null, "en", ONE_PUBLIC).text()).toMatch(/<section class="app-card"><img class="icon" src="\/apple-touch-icon\.png" alt=""/);
  });

  it("shows no card when no store listing is public or in a test", async () => {
    expect(await visit(USER_AGENTS["Chrome on a computer"], "en", NONE_SHOWN).text()).not.toContain(`<section class="app-card"`);
  });
});
