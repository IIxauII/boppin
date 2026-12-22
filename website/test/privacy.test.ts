import { describe, expect, it } from "vitest";
import type { HTMLElement } from "node-html-parser";
import type { Language } from "@boppin/texts/website";
import { privacyPage } from "../src/pages/privacy";
import { FOOTERS } from "./footers";
import { eachSays, links, pageOf, says, textOf, the } from "./page";
import { answered, askedInMarkdown } from "./requests";

const privacy = (language: Language = "en"): Promise<HTMLElement> => pageOf(answered(privacyPage(language)));

const mainSays = async (language: Language = "en"): Promise<string> => says(await privacy(language), "main");

const sectionIds = (page: HTMLElement, headings = "h2, h3") =>
  page.querySelectorAll(headings).map((heading) => heading.getAttribute("id"));

describe("the Privacy policy and terms page", () => {
  it("is titled so, and lets search engines index it", async () => {
    const page = await privacy();
    expect(says(page, "title")).toBe("Privacy policy and terms · boppin");
    expect(says(page, "h1")).toBe("Privacy policy and terms");
    expect(page.querySelectorAll('meta[name="robots"]')).toEqual([]);
  });

  it("says boppin uses YouTube API Services, links Google's Privacy Policy, and binds users to YouTube's Terms of Service", async () => {
    const main = the(await privacy(), "main");
    expect(textOf(main)).toContain("boppin uses YouTube API Services");
    expect(textOf(main)).toContain("you agree to be bound by the YouTube Terms of Service");
    expect(links(main)).toContainEqual(["Google Privacy Policy", "https://www.google.com/policies/privacy"]);
    expect(links(main)).toContainEqual(["YouTube Terms of Service", "https://www.youtube.com/t/terms"]);
  });

  it("gives boppin's address as the contact and the public issue list as a second route for bugs, before what boppin keeps", async () => {
    const page = await privacy();
    expect(says(page, "h2#contact")).toBe("Contact");
    const contact = the(page, "h2#contact + p");
    expect(textOf(contact)).toBe(
      "Write to boppin@boppin.de. Bugs can also go to boppin's public issue list on GitHub.",
    );
    expect(links(contact)).toEqual([
      ["boppin@boppin.de", "mailto:boppin@boppin.de"],
      ["boppin's public issue list on GitHub", "https://github.com/IIxauII/boppin/issues"],
    ]);
    expect(sectionIds(page, "h2").slice(0, 2)).toEqual(["contact", "what"]);
  });

  it("covers boppin.de and the boppin apps, and never says that nothing is collected", async () => {
    for (const language of ["en", "de"] as const) {
      expect(await mainSays(language)).not.toMatch(
        /collects? nothing|nothing is collected|collects? no data|no data is collected|sammelt (nichts|keine Daten)|erhebt (nichts|keine Daten)|keine Daten (gesammelt|erhoben)/iu,
      );
    }
    expect(await mainSays()).toContain("This page covers boppin.de and the boppin apps.");
  });
});

describe("what the privacy page says is kept", () => {
  it("names what boppin reads and keeps about its reader, and how long it is kept", async () => {
    const page = await privacy();
    expect(sectionIds(page, "h3")).toEqual(["logs", "country", "saved-music-app", "pasted", "cover-art"]);
    expect(eachSays(page, "#saved-music-app + p code")).toEqual(["saved-music-app"]);
    const main = says(page, "main");
    for (const said of [
      "legitimate interest in running the service you use and keeping it working (Art. 6(1)(f) GDPR)",
      "a cookie named saved-music-app, kept for one year",
      "your IP address, your browser or the boppin app, and your approximate location",
      "The logs and traces are deleted after 7 days.",
      "boppin reads the country Cloudflare gives for your connection",
      "so that app's servers see your IP address and your browser or the boppin app",
    ])
      expect(main).toContain(said);
  });

  it("says what the boppin apps keep on the device, and how to remove it", async () => {
    const main = await mainSays();
    expect(main).toContain(
      "and in a boppin app as a setting. The boppin apps keep a few other settings there too, such as whether you've seen the first-open slides.",
    );
    expect(main).toContain("deleting a boppin app removes its settings");
    expect(main).not.toContain("crash");
  });

  it("says a pasted link is kept without its sharing code, that typed words go to Deezer and into a trace, and that searches are limited by IP address", async () => {
    const main = await mainSays();
    for (const said of [
      "It is kept without anything after its address, such as a sharing code, and with nothing that says who it came from.",
      "Words you type to find a song go to Deezer, which does the search, with nothing that says who typed them. boppin does not keep them, apart from the trace above.",
      "One request in ten also gets a trace of how long each step took, which can hold the words of a song search.",
      "boppin uses this only to find faults and stop abuse, for example by limiting how many song searches one IP address can make.",
      "receive song details and song links only, and Deezer the words of a song search, never anything about you.",
    ])
      expect(main).toContain(said);
  });
});

describe("what the privacy page says of a song link someone was sent", () => {
  it("says one sent on or opened by a boppin app is a paste, and that one already for the saved music app isn't sent", async () => {
    const pasted = says(await privacy(), "#pasted + p + p");
    expect(pasted).toContain(
      "A music app's song link that you send on with “Open in my music app”, or that a boppin app opens for you once “Links from other music apps” is set up, counts as pasted: the boppin app sends it to boppin, which finds the song and keeps the link as above.",
    );
    expect(pasted).toContain("A link the boppin app recognises as already for your saved music app isn't sent.");
  });

  it("says the Safari extension reads only the address of music apps' pages, and neither keeps it nor sends anything else", async () => {
    expect(says(await privacy(), "#pasted + p + p")).toContain(
      "On the iPhone, “Links from other music apps” is boppin's Safari extension: it runs only on music apps' sites, reads only the address of a page you open there, doesn't keep it, and sends nothing else.",
    );
  });
});

describe("what the privacy page says about its reader alone", () => {
  it.each(["en", "de"] as const)(
    "says nothing of how boppin works that is not about its reader, in %s",
    async (language) => {
      const main = await mainSays(language);
      for (const detail of [
        "ISRC",
        "album",
        "Album",
        "log line",
        "Logzeile",
        "analytics",
        "Analyse",
        "one minute",
        "eine Minute",
      ])
        expect(main).not.toContain(detail);
      expect((await privacy(language)).querySelectorAll("#bops, #song-search, #apps, #youtube, #changes")).toEqual([]);
    },
  );

  it("names the reader's rights, deletion by boppin's own address, and that address as the only one to write to", async () => {
    const page = await privacy();
    const main = the(page, "main");
    for (const right of ["access", "erasure", "object", "complain to a data protection supervisory authority"])
      expect(textOf(main)).toContain(right);
    expect(textOf(main)).toContain(
      "To use them, or to ask for data about you or a bop to be deleted, write to boppin@boppin.de.",
    );
    const addresses = page.querySelectorAll('a[href^="mailto:"]').map((link) => link.getAttribute("href"));
    expect(new Set(addresses)).toEqual(new Set(["mailto:boppin@boppin.de"]));
    expect(page.toString().toLowerCase()).not.toContain("gmail");
    expect(textOf(main)).not.toMatch(/\[[A-Z ]+\]/u);
  });
});

const MARKDOWN_HEADING: Readonly<Record<string, string>> = { H2: "##", H3: "###" };

const CONTACT: readonly [string, string] = ["boppin@boppin.de", "mailto:boppin@boppin.de"];
const TRACKER = "https://github.com/IIxauII/boppin/issues";
const GOOGLE = "https://www.google.com/policies/privacy";
const YOUTUBE = "https://www.youtube.com/t/terms";

const GERMAN = {
  language: "de",
  title: "Datenschutzerklärung und Nutzungsbedingungen",
  updated: "Zuletzt aktualisiert am 22. Dezember 2026",
  headings: {
    contact: "Kontakt",
    "saved-music-app": "Deine gespeicherte Musik-App",
    pasted: "Was du einfügst, teilst oder tippst",
  },
  sentences: [
    "im Browser als Cookie namens saved-music-app, ein Jahr lang, und in einer boppin-App als Einstellung.",
    "wähl in den Einstellungen von boppin.de unter „Links öffnen in“ „Jedes Mal fragen“",
    "so eine Aufzeichnung kann die Wörter einer Songsuche enthalten.",
    "etwa indem es begrenzt, wie viele Songsuchen eine IP-Adresse machen kann.",
    "Die Logs und Aufzeichnungen werden nach 7 Tagen gelöscht.",
    "Er wird ohne alles gespeichert, was nach seiner Adresse kommt, etwa einen Teilen-Code, und ohne etwas, das sagt, von wem er kommt.",
    "Sie läuft nur auf den Websites der Musik-Apps, liest nur die Adresse einer Seite, die du dort öffnest, speichert sie nicht und sendet sonst nichts.",
    "Die boppin-Apps speichern dort noch ein paar weitere Einstellungen, etwa ob du die Folien beim ersten Öffnen gesehen hast.",
    "Cover werden direkt von der Musik-App geladen, von der sie kommen",
    "boppin nutzt die YouTube API Services, um Songs in YouTube Music zu finden.",
    "Diese Seite gilt für boppin.de und die boppin-Apps.",
    "Schreib an boppin@boppin.de. Fehler kannst du auch in der öffentlichen Issue-Liste von boppin auf GitHub melden.",
    "Um sie zu nutzen oder um Daten über dich oder einen Bop löschen zu lassen, schreib an boppin@boppin.de.",
  ],
  links: [
    ["", "/"],
    CONTACT,
    ["öffentlichen Issue-Liste von boppin auf GitHub", TRACKER],
    ["Datenschutzerklärung von Google", GOOGLE],
    CONTACT,
    ["Nutzungsbedingungen von YouTube", YOUTUBE],
  ],
  home: "boppin, Startseite",
  footer: FOOTERS.de,
} as const;
const ENGLISH = {
  language: "en",
  title: "Privacy policy and terms",
  updated: "Last updated 22 December 2026",
  headings: { contact: "Contact", "saved-music-app": "Your saved music app", pasted: "What you paste, share or type" },
  sentences: [
    "in a browser as a cookie named saved-music-app, kept for one year, and in a boppin app as a setting.",
    "choose “Ask each time” under “Open links in” in boppin.de's Settings",
    "which can hold the words of a song search.",
    "The logs and traces are deleted after 7 days.",
    "This page covers boppin.de and the boppin apps.",
    "Write to boppin@boppin.de. Bugs can also go to boppin's public issue list on GitHub.",
  ],
  links: [
    ["", "/"],
    CONTACT,
    ["boppin's public issue list on GitHub", TRACKER],
    ["Google Privacy Policy", GOOGLE],
    CONTACT,
    ["YouTube Terms of Service", YOUTUBE],
  ],
  home: "boppin, home",
  footer: FOOTERS.en,
} as const;

describe("the privacy page's language", () => {
  it.each([GERMAN, ENGLISH])("says everything in $language", async (expected) => {
    const page = await privacy(expected.language);
    expect(the(page, "html").getAttribute("lang")).toBe(expected.language);
    expect(says(page, "title")).toBe(`${expected.title} · boppin`);
    expect(says(page, "h1")).toBe(expected.title);
    expect(says(page, ".updated")).toBe(expected.updated);
    for (const [id, heading] of Object.entries(expected.headings)) expect(says(page, `#${id}`)).toBe(heading);
    for (const sentence of expected.sentences) expect(says(page, "main")).toContain(sentence);
    expect(links(the(page, "main"))).toEqual(expected.links);
    expect(the(page, "footer a.wordmark").getAttribute("aria-label")).toBe(expected.home);
    expect(links(the(page, "footer"))).toEqual(expected.footer);
  });

  it("has the same sections in both languages, and neither calls itself the binding one", async () => {
    expect(sectionIds(await privacy("de"))).toEqual(sectionIds(await privacy("en")));
    for (const language of ["en", "de"] as const)
      expect(await mainSays(language)).not.toMatch(/binding|prevail|maßgeblich|verbindlich|Vorrang/iu);
  });
});

describe("Privacy policy and terms in markdown", () => {
  it("stays English for a German reader", async () => {
    const english = await askedInMarkdown(privacyPage("en"));
    expect(await askedInMarkdown(privacyPage("de"))).toBe(english);
    expect(english).toContain('title: "Privacy policy and terms · boppin"');
    expect(english).toContain("# Privacy policy and terms\n\nLast updated 22 December 2026");
  });

  it("has every heading, every text and every link the page has", async () => {
    const main = the(await privacy(), "main");
    const markdown = await askedInMarkdown(privacyPage("en"));
    const headings = main.querySelectorAll("h2, h3");
    expect(headings.length).toBeGreaterThan(5);
    for (const heading of headings)
      expect(markdown).toContain(`\n${MARKDOWN_HEADING[heading.tagName]} ${textOf(heading)}\n`);
    const plain = markdown.replaceAll(/\[([^\]]+)\]\([^)]+\)/gu, "$1").replaceAll("`", "");
    for (const said of eachSays(main, "h1, h2, h3, p, li")) expect(plain).toContain(said);
    for (const [said, href] of links(main).filter(([text]) => text !== ""))
      expect(markdown).toContain(`[${said}](${href})`);
    expect(markdown).toContain("named `saved-music-app`");
  });

  it("is read from the only elements the page is built of", async () => {
    const tags = the(await privacy(), "main")
      .querySelectorAll("*")
      .map((element) => element.tagName.toLowerCase());
    const read = ["a", "svg", "path", "h1", "h2", "h3", "p", "ul", "li", "code"];
    expect([...new Set(tags)].filter((tag) => !read.includes(tag))).toEqual([]);
  });
});
