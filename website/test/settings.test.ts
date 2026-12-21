import { describe, expect, it } from "vitest";
import type { HTMLElement } from "node-html-parser";
import { CATALOG } from "@boppin/catalog";
import { settingsPage } from "../src/pages/settings";
import { meta, pageOf, says, textOf, the } from "./page";
import { askedInMarkdown, ORIGIN, requestTo, type Visit } from "./requests";

const settings = (visit: Visit = {}): Promise<HTMLElement> =>
  pageOf(settingsPage(requestTo(`${ORIGIN}/settings`, visit)));

const openLinksInSays = (page: HTMLElement) => says(page, "details.open-links > summary.row .value");

interface Choice {
  readonly name: string;
  readonly href: string | undefined;
  readonly ticked: boolean;
}

function openLinksIn(page: HTMLElement): Choice[] {
  return page.querySelectorAll("details.open-links li > a.row").map((row) => ({
    name: says(row, ".name"),
    href: row.getAttribute("href"),
    ticked: row.getAttribute("aria-current") === "true" && row.querySelector("svg.tick") !== null,
  }));
}

describe("the Settings page", () => {
  it("has no record, no script and no footer, and stays out of search results", async () => {
    const page = await settings();
    expect(says(page, "title")).toBe("Settings · boppin");
    expect(says(page, "h1.sr-only")).toBe("Settings");
    expect(meta(page, "robots")).toBe("noindex");
    expect(page.querySelectorAll(".deck, script, footer, .notice")).toEqual([]);
  });

  it("has three rows: Open links in, Privacy and terms, and Source code, which leaves for GitHub", async () => {
    const page = await settings();
    const rows = page.querySelectorAll("summary.row, .group > a.row");
    expect(rows.map((row) => [says(row, ".name"), row.getAttribute("href")])).toEqual([
      ["Open links in", undefined],
      ["Privacy and terms", "/privacy"],
      ["Source code", "https://github.com/IIxauII/boppin"],
    ]);
    expect(rows.map((row) => row.querySelector("svg.end.leaves") !== null)).toEqual([false, false, true]);
  });

  it("leads back to the landing page with a ‹ named Back, also when opened by its address", async () => {
    const back = the(await settings(), "a.back.round");
    expect(back.attributes).toMatchObject({ href: "/", "aria-label": "Back", title: "Back" });
  });
});

describe("what Open links in names and ticks", () => {
  it("without a Saved music app, names Ask each time and ticks it, then lists every music app in the Worker's order", async () => {
    const page = await settings();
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
    const page = await settings({ headers: { Cookie: "saved-music-app=deezer" } });
    expect(openLinksInSays(page)).toBe("Deezer");
    const listed = openLinksIn(page);
    expect(listed.filter((entry) => entry.ticked).map((entry) => entry.name)).toEqual(["Deezer"]);
    expect(listed[5]?.name).toBe("Deezer");
  });
});

describe("the list under Open links in", () => {
  it("gives each music app its mark, and Ask each time none", async () => {
    const rows = (await settings()).querySelectorAll("details.open-links li > a.row");
    expect(rows).toHaveLength(12);
    expect(rows.map((row) => row.querySelector("svg.ic:first-child") !== null)).toEqual([
      false,
      ...Array.from({ length: 11 }, () => true),
    ]);
    expect(rows[0]!.getAttribute("class")).toBe("row");
    expect(rows[1]!.getAttribute("class")).toBe("row music-app-spotify");
    for (const row of rows) expect(row.getAttribute("rel")).toBe("nofollow");
  });

  it("orders the music apps for the reader's country", async () => {
    const listed = openLinksIn(await settings({ country: "CN" }));
    expect(listed.slice(0, 3).map((entry) => entry.name)).toEqual(["Ask each time", "QQ Music", "Apple Music"]);
  });

  it("is a folded list in a <details>, which opens without a script", async () => {
    const page = await settings({ headers: { Cookie: "saved-music-app=deezer" } });
    const list = the(page, "details.open-links");
    expect(list.hasAttribute("open")).toBe(false);
    expect(the(list, "ul").getAttribute("aria-label")).toBe("Open links in");
  });
});

describe("Settings' language", () => {
  it.each([
    [
      "de",
      {
        title: "Einstellungen · boppin",
        heading: "Einstellungen",
        back: ["Zurück", "Zurück"],
        openLinksIn: ["Links öffnen in", "Jedes Mal fragen"],
        rows: [
          ["Datenschutz und Nutzungsbedingungen", "/privacy"],
          ["Quellcode", "https://github.com/IIxauII/boppin"],
        ],
      },
    ],
    [
      "en",
      {
        title: "Settings · boppin",
        heading: "Settings",
        back: ["Back", "Back"],
        openLinksIn: ["Open links in", "Ask each time"],
        rows: [
          ["Privacy and terms", "/privacy"],
          ["Source code", "https://github.com/IIxauII/boppin"],
        ],
      },
    ],
  ] as const)("says everything in %s", async (language, expected) => {
    const page = await settings({ headers: { "Accept-Language": language } });
    expect(the(page, "html").getAttribute("lang")).toBe(language);
    const back = the(page, "a.back");
    expect({
      title: says(page, "title"),
      heading: says(page, "h1"),
      back: [back.getAttribute("aria-label"), back.getAttribute("title")],
      openLinksIn: [says(page, "summary .name"), openLinksInSays(page)],
      rows: page.querySelectorAll(".group > a.row").map((row) => [textOf(row), row.getAttribute("href")]),
    }).toEqual(expected);
  });

  it("names the Saved music app in German too", async () => {
    const headers = { "Accept-Language": "de", Cookie: "saved-music-app=apple" };
    expect(openLinksInSays(await settings({ headers }))).toBe("Apple Music");
  });
});

describe("Settings in markdown", () => {
  it("gives an agent its rows in English markdown", async () => {
    const headers = { "Accept-Language": "de", Cookie: "saved-music-app=apple" };
    const asked = await askedInMarkdown(settingsPage(requestTo(`${ORIGIN}/settings`, { headers })), headers);
    expect(asked).toContain("# Settings\n\nOpen links in: Apple Music");
    expect(asked).toContain(`[Privacy and terms](${ORIGIN}/privacy)`);
    expect(asked).toContain("[Source code](https://github.com/IIxauII/boppin)");
  });
});
