import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import { matched, storelessRouter } from "./helpers";
import { SPOTIFY_LINK } from "./song-links";
import { ORIGIN, setup, asking, postForm, paste, sectionIds } from "./router-requests";

beforeEach(resetBops);

describe("GET /privacy", () => {
  it("shows the Privacy policy and terms page under the same security headers as every page, and lets search engines index it", async () => {
    const { request } = setup();
    const response = await request("/privacy");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Content-Security-Policy")).toMatch(
      /^default-src 'none'; style-src 'nonce-[^']+'; script-src 'nonce-[^']+'; img-src /u,
    );
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const page = await response.text();
    expect(page).toContain("<title>Privacy policy and terms · boppin</title>");
    expect(page).toContain("<h1>Privacy policy and terms</h1>");
    expect(page).not.toContain('name="robots"');
    expect((await request("/privacy", { method: "HEAD" })).status).toBe(200);
  });

  it("says boppin uses YouTube API Services, links Google's Privacy Policy, and binds users to YouTube's Terms of Service", async () => {
    const { request } = setup();
    const page = await (await request("/privacy")).text();
    expect(page).toContain("boppin uses YouTube API Services");
    expect(page).toContain('<a href="https://www.google.com/policies/privacy">Google Privacy Policy</a>');
    expect(page).toContain("you agree to be bound by the");
    expect(page).toContain('<a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>');
  });

  it("gives boppin's address as the contact and the public issue list as a second route for bugs, before what boppin keeps", async () => {
    const { request } = setup();
    const page = await (await request("/privacy")).text();
    const contact = matched(/<h2 id="contact">Contact<\/h2>([\s\S]*?)<h2 /u, page);
    expect(contact).toContain(
      'Write to <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>. Bugs can also go to <a href="https://github.com/IIxauII/boppin/issues">boppin&#39;s public issue list on GitHub</a>.',
    );
    expect(contact).not.toContain("tracker");
    expect(page.indexOf('id="contact"')).toBeLessThan(page.indexOf('id="what"'));
  });

  it("covers boppin.de and the boppin apps, and never says that nothing is collected", async () => {
    const { request } = setup();
    for (const language of ["en", "de"]) {
      const page = await (await request("/privacy", { headers: { "Accept-Language": language } })).text();
      const main = matched(/<main[\s\S]*<\/main>/u, page);
      expect(main).not.toMatch(
        /collects? nothing|nothing is collected|collects? no data|no data is collected|sammelt (nichts|keine Daten)|erhebt (nichts|keine Daten)|keine Daten (gesammelt|erhoben)/iu,
      );
    }
    expect(await (await request("/privacy")).text()).toContain("This page covers boppin.de and the boppin apps.");
  });
});

describe("what the privacy page says is kept", () => {
  it("names what boppin reads and keeps about its reader, and how long it is kept", async () => {
    const { request } = setup();
    const page = await (await request("/privacy")).text();
    const sections = [...page.matchAll(/<h3 id="([^"]+)">/gu)].map((match) => match[1]);
    expect(sections).toEqual(["logs", "country", "saved-music-app", "pasted", "cover-art"]);
    expect(page).toContain(
      "legitimate interest in running the service you use and keeping it working (Art. 6(1)(f) GDPR)",
    );
    expect(page).toContain("a cookie named <code>saved-music-app</code>, kept for one year");
    expect(page).toContain("your IP address, your browser or the boppin app, and your approximate location");
    expect(page).toContain("The logs and traces are deleted after 7 days.");
    expect(page).toContain("boppin reads the country Cloudflare gives for your connection");
    expect(page).toContain("so that app&#39;s servers see your IP address and your browser or the boppin app");
  });

  it("says what the boppin apps keep on the device, and how to remove it", async () => {
    const { request } = setup();
    const page = await (await request("/privacy")).text();
    expect(page).toContain(
      "and in a boppin app as a setting. The boppin apps keep a few other settings there too, such as whether you&#39;ve seen the first-open slides.",
    );
    expect(page).toContain("deleting a boppin app removes its settings");
    expect(page).not.toContain("crash");
  });

  it("says a pasted link is kept without its sharing code, that typed words go to Deezer and into a trace, and that searches are limited by IP address", async () => {
    const { request } = setup();
    const page = await (await request("/privacy")).text();
    expect(page).toContain(
      "It is kept without anything after its address, such as a sharing code, and with nothing that says who it came from.",
    );
    expect(page).toContain(
      "Words you type to find a song go to Deezer, which does the search, with nothing that says who typed them. boppin does not keep them, apart from the trace above.",
    );
    expect(page).toContain(
      "One request in ten also gets a trace of how long each step took, which can hold the words of a song search.",
    );
    expect(page).toContain(
      "boppin uses this only to find faults and stop abuse, for example by limiting how many song searches one IP address can make.",
    );
    expect(page).toContain(
      "receive song details and song links only, and Deezer the words of a song search, never anything about you.",
    );
  });
});

describe("what the privacy page says about its reader alone", () => {
  it("says nothing of how boppin works that is not about its reader", async () => {
    const { request } = setup();
    for (const language of ["en", "de"]) {
      const page = await (await request("/privacy", { headers: { "Accept-Language": language } })).text();
      const main = matched(/<main[\s\S]*<\/main>/u, page);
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
      for (const section of ['id="bops"', 'id="song-search"', 'id="apps"', 'id="youtube"', 'id="changes"'])
        expect(main).not.toContain(section);
    }
  });

  it("names the reader's rights, deletion by boppin's own address, and that address as the only one to write to", async () => {
    const { request } = setup();
    const page = await (await request("/privacy")).text();
    for (const right of ["access", "erasure", "object", "complain to a data protection supervisory authority"])
      expect(page).toContain(right);
    expect(page).toContain(
      'To use them, or to ask for data about you or a bop to be deleted, write to <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>.',
    );
    expect(new Set([...page.matchAll(/mailto:([^"]+)/gu)].map((match) => match[1]))).toEqual(
      new Set(["boppin@boppin.de"]),
    );
    expect(page.toLowerCase()).not.toContain("gmail");
    expect(page).not.toMatch(/\[[A-Z ]+\]/u);
  });
});

const GERMAN = [
  '<html lang="de">',
  "<title>Datenschutzerklärung und Nutzungsbedingungen · boppin</title>",
  "<h1>Datenschutzerklärung und Nutzungsbedingungen</h1>",
  '<p class="updated">Zuletzt aktualisiert am 15. Dezember 2026</p>',
  '<h3 id="saved-music-app">Deine gespeicherte Musik-App</h3>',
  "im Browser als Cookie namens <code>saved-music-app</code>, ein Jahr lang, und in einer boppin-App als Einstellung.",
  "wähl in den Einstellungen von boppin.de unter „Links öffnen in“ „Jedes Mal fragen“",
  "so eine Aufzeichnung kann die Wörter einer Songsuche enthalten.",
  "etwa indem es begrenzt, wie viele Songsuchen eine IP-Adresse machen kann.",
  "Die Logs und Aufzeichnungen werden nach 7 Tagen gelöscht.",
  '<h3 id="pasted">Was du einfügst, teilst oder tippst</h3>',
  "Er wird ohne alles gespeichert, was nach seiner Adresse kommt, etwa einen Teilen-Code, und ohne etwas, das sagt, von wem er kommt.",
  "Die boppin-Apps speichern dort noch ein paar weitere Einstellungen, etwa ob du die Folien beim ersten Öffnen gesehen hast.",
  "Cover werden direkt von der Musik-App geladen, von der sie kommen",
  "boppin nutzt die YouTube API Services, um Songs in YouTube Music zu finden.",
  "Diese Seite gilt für boppin.de und die boppin-Apps.",
  '<h2 id="contact">Kontakt</h2>',
  'Schreib an <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>. Fehler kannst du auch in der <a href="https://github.com/IIxauII/boppin/issues">öffentlichen Issue-Liste von boppin auf GitHub</a> melden.',
  'Um sie zu nutzen oder um Daten über dich oder einen Bop löschen zu lassen, schreib an <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>.',
  '<a href="https://www.google.com/policies/privacy">Datenschutzerklärung von Google</a>',
  '<a href="https://www.youtube.com/t/terms">Nutzungsbedingungen von YouTube</a>',
  '<a href="/">Bop teilen</a>',
  'aria-label="boppin, Startseite"',
  '<a href="/privacy">Datenschutzerklärung und Nutzungsbedingungen</a>',
] as const;
const ENGLISH = [
  '<html lang="en">',
  "<title>Privacy policy and terms · boppin</title>",
  "<h1>Privacy policy and terms</h1>",
  '<p class="updated">Last updated 15 December 2026</p>',
  '<h3 id="saved-music-app">Your saved music app</h3>',
  "in a browser as a cookie named <code>saved-music-app</code>, kept for one year, and in a boppin app as a setting.",
  "choose “Ask each time” under “Open links in” in boppin.de&#39;s Settings",
  "which can hold the words of a song search.",
  "The logs and traces are deleted after 7 days.",
  "This page covers boppin.de and the boppin apps.",
  '<h2 id="contact">Contact</h2>',
  'Write to <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>. Bugs can also go to <a href="https://github.com/IIxauII/boppin/issues">boppin&#39;s public issue list on GitHub</a>.',
  '<h3 id="pasted">What you paste, share or type</h3>',
  '<a href="https://www.google.com/policies/privacy">Google Privacy Policy</a>',
  '<a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>',
  '<a href="/">Share a bop</a>',
  'aria-label="boppin, home"',
  '<a href="/privacy">Privacy policy and terms</a>',
] as const;
const ASKED = [
  ["de", GERMAN],
  ["en", ENGLISH],
  ["fr", ENGLISH],
  [null, ENGLISH],
] as const;

describe("the privacy page's language", () => {
  it.each(ASKED)("answers Accept-Language %s in its language", async (language, says) => {
    const { request } = setup();
    const response = await request("/privacy", asking(language));
    expect(response.status).toBe(200);
    expect(response.headers.get("Vary")).toBe("Accept, Accept-Language");
    const page = await response.text();
    for (const text of says) expect(page).toContain(text);
  });

  it("has the same sections in both languages, and neither calls itself the binding one", async () => {
    const { request } = setup();
    const english = await (await request("/privacy")).text();
    const german = await (await request("/privacy", { headers: { "Accept-Language": "de" } })).text();
    expect(sectionIds(german)).toEqual(sectionIds(english));
    for (const page of [english, german]) expect(page).not.toMatch(/binding|prevail|maßgeblich|verbindlich|Vorrang/iu);
  });

  it("keeps the markdown English for a reader who asks for German", async () => {
    const { request } = setup();
    const english = await (await request("/privacy", { headers: { Accept: "text/markdown" } })).text();
    const asked = await (
      await request("/privacy", { headers: { Accept: "text/markdown", "Accept-Language": "de" } })
    ).text();
    expect(asked).toBe(english);
    expect(asked).toContain("# Privacy policy and terms\n\nLast updated 15 December 2026");
  });
});

describe("the Privacy policy and terms link", () => {
  const LINK = '<a href="/privacy">Privacy policy and terms</a>';

  it("is on a bop page, the not-found page, the support page and as a row of Settings", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    for (const path of [`/s/${id}`, "/s/AAAAAAAA", "/nothing-here", "/support"]) {
      expect(await (await request(path)).text(), path).toContain(LINK);
    }
    expect(await (await request("/settings")).text()).toContain(
      '<a class="row" href="/privacy"><span class="name">Privacy and terms</span>',
    );
  });

  it("is on the page for an error boppin didn't expect", async () => {
    const response = await storelessRouter().fetch(new Request(`${ORIGIN}/`), env, createExecutionContext());
    expect(response.status).toBe(500);
    expect(await response.text()).toContain(LINK);
  });

  it("is not on the landing page in any state: its Settings button leads to Settings, which has it", async () => {
    const { request } = setup();
    await paste(request, SPOTIFY_LINK);
    const pages = [
      await request("/"),
      await request("/", { headers: { Cookie: "saved-music-app=deezer" } }),
      await postForm(request, "not a link"),
    ];
    for (const response of pages) expect(await response.text()).not.toContain('href="/privacy"');
  });
});
