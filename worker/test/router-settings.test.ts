import { beforeEach, describe, expect, it } from "vitest";
import { CATALOG } from "@boppin/catalog";
import { resetBops } from "./bops";
import { matched } from "./helpers";
import { ORIGIN, setup, asking } from "./router-setup";

beforeEach(resetBops);

describe("GET /settings", () => {
  it("shows Settings without a record or a script, kept out of search results", async () => {
    const { request } = setup();
    const response = await request("/settings");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const page = await response.text();
    expect(page).toContain("<title>Settings · boppin</title>");
    expect(page).toContain('<h1 class="sr-only">Settings</h1>');
    expect(page).toContain('<meta name="robots" content="noindex">');
    expect(page).not.toContain('class="deck"');
    expect(page).not.toContain("<script");
    expect(page).not.toContain("<footer");
    expect((await request("/settings", { method: "HEAD" })).status).toBe(200);
  });

  it("has three rows: Open links in, Privacy and terms, and Source code, which leaves for GitHub", async () => {
    const { request } = setup();
    const page = await (await request("/settings")).text();
    const rows = [
      ...page.matchAll(/<(?:summary|a) class="row"(?: href="([^"]+)")?><span class="name">([^<]+)<\/span>/gu),
    ].map((match) => [match[2], match[1]]);
    expect(rows).toEqual([
      ["Open links in", undefined],
      ["Privacy and terms", "/privacy"],
      ["Source code", "https://github.com/IIxauII/boppin"],
    ]);
    expect(page).toMatch(
      /<a class="row" href="https:\/\/github\.com\/IIxauII\/boppin"><span class="name">Source code<\/span><svg class="end leaves"/u,
    );
  });

  it("leads back to the landing page with a ‹ named Back, also when opened by its address", async () => {
    const { request } = setup();
    const page = await (await request("/settings")).text();
    expect(page).toContain('<a class="back round" href="/" aria-label="Back" title="Back">');
  });
});

/** The Settings page's "Open links in" list: each entry's name, its link, and whether it is ticked. */
function openLinksIn(page: string): Array<{ readonly name: string; readonly href: string; readonly ticked: boolean }> {
  const list = matched(/<details class="open-links">([\s\S]*?)<\/details>/u, page);
  return [
    ...list.matchAll(
      /<a class="row[^"]*" href="([^"]+)" rel="nofollow"( aria-current="true")?>[\s\S]*?<span class="name">([^<]+)<\/span>([\s\S]*?)<\/a>/gu,
    ),
  ].map((match) => ({
    name: match[3]!,
    href: match[1]!,
    ticked: match[2] !== undefined && match[4]!.includes('class="tick"'),
  }));
}

/** What the folded "Open links in" row names at its right. */
function openLinksInSays(page: string): string | undefined {
  return /<summary class="row"><span class="name">[^<]+<\/span><span class="value">([^<]+)<\/span>/u.exec(page)?.[1];
}

describe("what Open links in names and ticks", () => {
  it("without a Saved music app, names Ask each time and ticks it, then lists every music app in the Worker's order", async () => {
    const { request } = setup();
    const page = await (await request("/settings")).text();
    expect(openLinksInSays(page)).toBe("Ask each time");
    expect(openLinksIn(page)).toEqual([
      { name: "Ask each time", href: "/change", ticked: true },
      ...[
        "Spotify",
        "YouTube Music",
        "Apple Music",
        "Amazon Music",
        "Deezer",
        "Tidal",
        "SoundCloud",
        "Qobuz",
        "Audiomack",
        "Bandcamp",
        "QQ Music",
      ].map((name) => ({
        name,
        href: `/change?music-app=${CATALOG.find((musicApp) => musicApp.name === name)?.id}`,
        ticked: false,
      })),
    ]);
  });

  it("with a Saved music app, names it on the first row and ticks it where it falls in the list", async () => {
    const { request } = setup();
    const page = await (await request("/settings", { headers: { Cookie: "saved-music-app=deezer" } })).text();
    expect(openLinksInSays(page)).toBe("Deezer");
    expect(
      openLinksIn(page)
        .filter((entry) => entry.ticked)
        .map((entry) => entry.name),
    ).toEqual(["Deezer"]);
    expect(
      openLinksIn(page)
        .map((entry) => entry.name)
        .indexOf("Deezer"),
    ).toBe(5);
  });
});

describe("the list under Open links in", () => {
  it("gives each music app its mark, and Ask each time none", async () => {
    const { request } = setup();
    const page = await (await request("/settings")).text();
    const list = matched(/<details class="open-links">([\s\S]*?)<\/details>/u, page);
    expect(list).toContain(
      '<a class="row" href="/change" rel="nofollow" aria-current="true"><span class="name">Ask each time</span>',
    );
    expect(list).toContain(
      '<a class="row music-app-spotify" href="/change?music-app=spotify" rel="nofollow"><svg class="ic"',
    );
  });

  it("orders the music apps for the reader's country", async () => {
    const { request } = setup();
    const page = await (await request("/settings", { cf: { country: "CN" } })).text();
    expect(
      openLinksIn(page)
        .map((entry) => entry.name)
        .slice(0, 3),
    ).toEqual(["Ask each time", "QQ Music", "Apple Music"]);
  });

  it("is a folded list in a <details>, which opens without a script", async () => {
    const { request } = setup();
    const page = await (await request("/settings", { headers: { Cookie: "saved-music-app=deezer" } })).text();
    expect(page).toContain('<details class="open-links"><summary class="row">');
    expect(page).not.toContain("<details open");
    expect(page).toContain('<ul aria-label="Open links in">');
  });
});

describe("Settings' language", () => {
  it.each([
    [
      "de",
      "Einstellungen",
      [
        '<h1 class="sr-only">Einstellungen</h1>',
        'aria-label="Zurück" title="Zurück"',
        '<span class="name">Links öffnen in</span><span class="value">Jedes Mal fragen</span>',
        "Datenschutz und Nutzungsbedingungen",
        "Quellcode",
        '<html lang="de">',
      ],
    ],
    [
      "en",
      "Settings",
      [
        '<h1 class="sr-only">Settings</h1>',
        'aria-label="Back" title="Back"',
        '<span class="name">Open links in</span><span class="value">Ask each time</span>',
        "Privacy and terms",
        "Source code",
        '<html lang="en">',
      ],
    ],
  ] as const)("answers Accept-Language %s in its language", async (language, title, says) => {
    const { request } = setup();
    const response = await request("/settings", asking(language));
    expect(response.headers.get("Vary")).toBe("Accept, Accept-Language, User-Agent");
    const page = await response.text();
    expect(page).toContain(`<title>${title} · boppin</title>`);
    for (const text of says) expect(page).toContain(text);
  });

  it("names the Saved music app in German too", async () => {
    const { request } = setup();
    const page = await (await request("/settings", asking("de", { Cookie: "saved-music-app=apple" }))).text();
    expect(openLinksInSays(page)).toBe("Apple Music");
  });
});

describe("the card for the boppin app on Settings", () => {
  it.each([
    [
      "an iPhone",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
      /<section class="app-card">.*<h2>boppin for iPhone<\/h2>.*<a class="btn primary" href="https:\/\/apps\.apple\.com\/app\/id6841894901">App Store<svg/su,
    ],
    [
      "an Android phone, while Google Play's listing is in a test",
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36",
      /<section class="app-card">.*<h2>boppin for Android<\/h2>.*<a class="btn primary" href="https:\/\/groups\.google\.com\/g\/bopping-test">Test group<svg.*<a class="btn primary" href="https:\/\/play\.google\.com\/apps\/testing\/de\.boppin">Google Play \(test\)<svg/su,
    ],
  ] as const)("ends on the card for the boppin app as %s sees it", async (_, userAgent, card) => {
    const { request } = setup();
    const page = await (await request("/settings", { headers: { "User-Agent": userAgent } })).text();
    expect(page).toMatch(card);
  });
});

describe("Settings in markdown", () => {
  it("gives an agent its rows in English markdown", async () => {
    const { request } = setup();
    const asked = await (
      await request("/settings", {
        headers: { Accept: "text/markdown", "Accept-Language": "de", Cookie: "saved-music-app=apple" },
      })
    ).text();
    expect(asked).toContain("# Settings\n\nOpen links in: Apple Music");
    expect(asked).toContain(`[Privacy and terms](${ORIGIN}/privacy)`);
    expect(asked).toContain("[Source code](https://github.com/IIxauII/boppin)");
  });
});

const SAVED_FOR_A_YEAR = (musicApp: string) =>
  `saved-music-app=${musicApp}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax`;

describe("picking on the Settings page", () => {
  it("saves a music app for a year and goes back to Settings, which names it, folded and with no notice", async () => {
    const { request } = setup();
    const pick = openLinksIn(
      await (await request("/settings", { headers: { Cookie: "saved-music-app=spotify" } })).text(),
    ).find((entry) => entry.name === "Apple Music");
    const response = await request(pick!.href, { headers: { Cookie: "saved-music-app=spotify" } });
    expect(response.status).toBe(302);
    expect(response.headers.get("Set-Cookie")).toBe(SAVED_FOR_A_YEAR("apple"));
    expect(response.headers.get("Location")).toBe("/settings");

    const page = await (await request("/settings", { headers: { Cookie: "saved-music-app=apple" } })).text();
    expect(openLinksInSays(page)).toBe("Apple Music");
    expect(page).not.toContain("<details open");
    expect(page).not.toContain('class="notice"');
  });

  it("saves a first music app for a browser that has none", async () => {
    const { request } = setup();
    const pick = openLinksIn(await (await request("/settings")).text()).find((entry) => entry.name === "Tidal");
    const response = await request(pick!.href);
    expect(response.headers.get("Set-Cookie")).toBe(SAVED_FOR_A_YEAR("tidal"));
    expect(response.headers.get("Location")).toBe("/settings");
  });

  it("Ask each time clears the Saved music app and goes back to Settings, which names Ask each time", async () => {
    const { request } = setup();
    const ask = openLinksIn(
      await (await request("/settings", { headers: { Cookie: "saved-music-app=spotify" } })).text(),
    ).find((entry) => entry.name === "Ask each time");
    const response = await request(ask!.href, { headers: { Cookie: "saved-music-app=spotify" } });
    expect(response.headers.get("Set-Cookie")).toBe(
      "saved-music-app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
    );
    expect(response.headers.get("Location")).toBe("/settings");
    const page = await (await request(response.headers.get("Location")!)).text();
    expect(openLinksInSays(page)).toBe("Ask each time");
    expect(page).not.toContain('class="notice"');
  });
});
