import { describe, expect, it } from "vitest";
import type { HTMLElement } from "node-html-parser";
import type { Bop } from "@boppin/bop";
import { BOP_WITH_DEEZERS_REAL_LINK, bopPage, DEEZER_TRACK, FULL_BOP, RECORDING, searchLink } from "./bops";
import { bodyData, eachSays, links, meta, musicAppButtons, says, textOf, the } from "./page";
import { ORIGIN, PREVIEW_BOT } from "./requests";

const SHORT_LINK = `${ORIGIN}/s/${RECORDING.id}`;
const COVER = "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673";

const ONLY_DEEZERS_REAL_LINK: Bop = {
  ...FULL_BOP,
  links: FULL_BOP.links.map((link) => (link.musicApp === "deezer" ? link : searchLink(link.musicApp, RECORDING))),
};

const row = (page: HTMLElement, musicApp: string) => the(page, `a.music-app[data-music-app="${musicApp}"]`);

describe("the song on a bop page", () => {
  it("shows cover, title, artist and a button for every music app, its real link where there is one", async () => {
    const page = await bopPage(FULL_BOP);
    expect(says(page, "h1.title")).toBe("Never Gonna Give You Up");
    expect(says(page, ".artist")).toBe("Rick Astley");
    expect(the(page, "#sleeve .art img").getAttribute("src")).toBe(COVER);
    const shown = musicAppButtons(page);
    expect(shown.map(({ musicApp, search }) => [musicApp, search])).toEqual([
      ["spotify", false],
      ["youtube", true],
      ["apple", false],
      ["amazon", true],
      ["deezer", false],
      ["tidal", true],
      ["soundcloud", true],
      ["qobuz", true],
      ["audiomack", true],
      ["bandcamp", true],
      ["qqmusic", true],
    ]);
    expect(shown[4]?.href).toBe(DEEZER_TRACK);
    expect(page.querySelectorAll('a[href^="/change"]')).toEqual([]);
  });

  it("shows text from a music app as text, and falls back to the default preview image", async () => {
    const odd: Bop = {
      recording: { ...RECORDING, title: '<img src=x onerror=alert(1)> "Quoted"', artist: "Tom & Jerry <b>" },
      links: [{ musicApp: "deezer", trackId: "1", url: "https://www.deezer.com/track/1?a=1&b=2", match: "source" }],
    };
    const page = await bopPage(odd);
    expect(page.querySelectorAll("[onerror], b")).toEqual([]);
    expect(says(page, "h1.title")).toBe('<img src=x onerror=alert(1)> "Quoted"');
    expect(says(page, ".artist")).toBe("Tom & Jerry <b>");
    expect(meta(page, "og:title")).toBe('<img src=x onerror=alert(1)> "Quoted" – Tom & Jerry <b>');
    expect(row(page, "deezer").getAttribute("href")).toBe("https://www.deezer.com/track/1?a=1&b=2");
    expect(meta(page, "og:image")).toBe(`${ORIGIN}/og.png`);
  });
});

describe("a bop page's music app buttons", () => {
  it("lists search links among the real ones, with no group label", async () => {
    const page = await bopPage(ONLY_DEEZERS_REAL_LINK);
    expect(musicAppButtons(page).map(({ musicApp, search }) => [musicApp, search])).toEqual([
      ["spotify", true],
      ["youtube", true],
      ["apple", true],
      ["amazon", true],
      ["deezer", false],
      ["tidal", true],
      ["soundcloud", true],
      ["qobuz", true],
      ["audiomack", true],
      ["bandcamp", true],
      ["qqmusic", true],
    ]);
    expect(page.querySelectorAll(".group-label")).toEqual([]);
    expect(textOf(page)).not.toContain("No exact match");
  });

  it("makes every button alike but for its end mark, and names it Open in <music app> or <music app> search", async () => {
    const page = await bopPage(FULL_BOP);
    expect(says(row(page, "apple"), ".name")).toBe("Open in Apple Music");
    expect(eachSays(row(page, "apple"), ".name .sr-only")).toEqual(["Open in"]);
    expect(says(row(page, "youtube"), ".name")).toBe("YouTube Music search");
    expect(eachSays(row(page, "youtube"), ".name .sr-only")).toEqual(["search"]);
    const ends = page.querySelectorAll("a.music-app > .end:last-child");
    expect(ends).toHaveLength(11);
    expect(new Set(ends.map((end) => end.toString())).size).toBe(1);
    expect(ends[0]!.getAttribute("aria-hidden")).toBe("true");
    expect(ends[0]!.querySelectorAll("svg").map((mark) => mark.getAttribute("class"))).toEqual(["go", "find"]);
    expect(page.querySelectorAll(".tag")).toEqual([]);
  });
});

describe("a music app button's mark and data", () => {
  it("starts every music app button with that music app's mark, hidden from screen readers and styled without inline style", async () => {
    const page = await bopPage(FULL_BOP);
    const marks = page.querySelectorAll("a.music-app > svg.ic:first-child");
    expect(marks).toHaveLength(11);
    for (const mark of marks) {
      expect(mark.attributes).toMatchObject({
        viewBox: "0 0 24 24",
        width: "24",
        height: "24",
        "aria-hidden": "true",
        focusable: "false",
      });
      expect(mark.getAttribute("fill")).not.toBe("");
      expect(mark.childNodes.length).toBeGreaterThan(0);
      expect(mark.nextElementSibling?.classList.contains("name")).toBe(true);
    }
    expect(page.querySelectorAll("[style]")).toEqual([]);
  });

  it("gives each music app's button the address that saves it, which only the bar's Yes link uses", async () => {
    const page = await bopPage(FULL_BOP);
    expect(row(page, "deezer").attributes).toMatchObject({
      "data-name": "Deezer",
      "data-save": `/s/${RECORDING.id}?music-app=deezer`,
    });
    expect(page.querySelectorAll('a[href*="?music-app="]')).toEqual([]);
    const bar = the(page, ".save-offer");
    expect(says(bar, "a.btn.yes[data-save-offer-yes]")).toBe("Yes, skip it");
    expect(says(bar, "button.btn.no[data-save-offer-no]")).toBe("Not now");
  });
});

describe("a bop page's Copy and Share", () => {
  it("copies the short link from a click on the sleeve, and has Copy and Share beside the song for the page's script to show", async () => {
    const page = await bopPage(FULL_BOP);
    const sleeve = the(page, ".cover[data-spin]");
    expect(sleeve.attributes["data-copy"]).toBe(SHORT_LINK);
    expect(the(sleeve, ".copied[data-flash]").attributes).toMatchObject({ role: "status" });
    expect(says(sleeve, ".copied")).toBe("");
    const pair = the(page, ".meta .pass-on");
    expect(pair.hasAttribute("hidden")).toBe(true);
    expect(the(pair, "button[data-copy]").attributes).toEqual({
      class: "round",
      type: "button",
      "data-copy": SHORT_LINK,
      "data-copy-failed": "Couldn't copy",
      "data-copied": "Copied",
      "data-flash-in": "copy-said",
      "aria-label": "Copy link",
      title: "Copy link",
    });
    expect(the(pair, "#copy-said").getAttribute("role")).toBe("status");
    expect(says(pair, "#copy-said")).toBe("");
    const share = the(pair, "button[data-share]");
    expect(share.hasAttribute("hidden")).toBe(true);
    expect(share.attributes).toMatchObject({
      class: "round",
      type: "button",
      "data-share": SHORT_LINK,
      "data-title": "Never Gonna Give You Up – Rick Astley",
      "aria-label": "Share",
      title: "Share",
    });
    expect(page.querySelectorAll("nav.music-apps button")).toEqual([]);
  });

  it("fills Copy for the Maker alone, whose address bar gets the plain short link", async () => {
    const maker = await bopPage(FULL_BOP, "?made=1");
    expect(the(maker, "button[data-copy]").classList.contains("filled")).toBe(true);
    expect(bodyData(maker).address).toBe(`/s/${RECORDING.id}`);
    const receiver = await bopPage(FULL_BOP);
    expect(receiver.querySelectorAll(".filled")).toEqual([]);
    expect(bodyData(receiver).address).toBeUndefined();
  });
});

describe("a bop page's link preview and footer", () => {
  it("says the same in every link preview, whatever the real links are", async () => {
    for (const bop of [FULL_BOP, BOP_WITH_DEEZERS_REAL_LINK]) {
      const page = await bopPage(bop);
      expect(meta(page, "og:description")).toBe("Listen on the music app you use.");
      expect(meta(page, "description")).toBe("Listen on the music app you use.");
    }
  });

  it("gives a Preview bot the song, its cover and its short link, even with a music app saved", async () => {
    const page = await bopPage(FULL_BOP, "", {
      headers: { "User-Agent": PREVIEW_BOT, Cookie: "saved-music-app=deezer" },
    });
    expect(meta(page, "og:title")).toBe("Never Gonna Give You Up – Rick Astley");
    expect(meta(page, "og:image")).toBe(COVER);
    expect(meta(page, "og:url")).toBe(SHORT_LINK);
  });

  it("leaves the YouTube API Services notice to Privacy policy and terms, which it links", async () => {
    const page = await bopPage(FULL_BOP);
    expect(textOf(the(page, "body"))).not.toContain("YouTube API Services");
    expect(links(the(page, "footer"))).toContainEqual(["Privacy policy and terms", "/privacy"]);
  });

  it("offers to stop auto-opening a Saved music app, and nobody else", async () => {
    const page = await bopPage(FULL_BOP, "", { headers: { Cookie: "saved-music-app=tidal" } });
    expect(page.querySelectorAll(".notice")).toEqual([]);
    expect(textOf(page)).not.toContain("no exact match");
    const stop = the(page, 'footer a[href^="/change"]');
    expect(textOf(stop)).toBe("Stop auto-opening Tidal");
    expect(stop.attributes).toEqual({ href: `/change?id=${RECORDING.id}`, rel: "nofollow" });
    const old = await bopPage(FULL_BOP, "", { headers: { Cookie: "svc=deezer" } });
    expect(old.querySelectorAll('.notice, a[href^="/change"]')).toEqual([]);
  });
});

describe("what a bop page tells its script", () => {
  it("names only the Saved music app when no look runs", async () => {
    expect(bodyData(await bopPage(FULL_BOP))).toEqual({ "saved-music-app": "" });
  });

  it("says where to listen while a look runs", async () => {
    expect(bodyData(await bopPage(FULL_BOP, "", { looking: true }))).toEqual({
      "saved-music-app": "",
      live: `/api/v1/bop-pages/${RECORDING.id}/live`,
      links: `/api/v1/bop-pages/${RECORDING.id}/links`,
      "auto-open": "",
      "open-in-before": "Open in ",
      "open-in-after": "",
    });
  });

  it("gives the words around a music app's name for a real link it swaps in, in the reader's language", async () => {
    const page = await bopPage(FULL_BOP, "", {
      looking: true,
      headers: { "Accept-Language": "de-DE,de;q=0.9,en;q=0.8" },
    });
    expect(bodyData(page)).toMatchObject({ "open-in-before": "In ", "open-in-after": " öffnen" });
  });

  it("names the Saved music app the page Auto-opens if its real link arrives while a look runs", async () => {
    const tidal = { looking: true, headers: { Cookie: "saved-music-app=tidal" } };
    expect(bodyData(await bopPage(FULL_BOP, "", tidal))).toMatchObject({
      "saved-music-app": "tidal",
      "auto-open": "tidal",
    });
    expect(bodyData(await bopPage(FULL_BOP, "?show=1", tidal))).toMatchObject({
      "saved-music-app": "tidal",
      "auto-open": "",
    });
  });
});
