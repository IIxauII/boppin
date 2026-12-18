import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import { asking, seeded } from "./router-requests";

beforeEach(resetBops);

async function expectSays(response: Response, texts: readonly string[], id: string): Promise<void> {
  expect(response.status).toBe(200);
  expect(response.headers.get("Vary")).toBe("Accept, Accept-Language");
  const page = await response.text();
  for (const text of texts) expect(page).toContain(text.replaceAll("{id}", id));
}

const PREVIEW_BOT = "WhatsApp/2.23.20.0 A";
const SAVED = { Cookie: "saved-music-app=deezer" };

/** What each visit says, `{id}` standing for the bop's share ID. */
const GERMAN = {
  page: [
    '<html lang="de">',
    '<meta name="description" content="Hör den Song in deiner Musik-App.">',
    '<meta property="og:description" content="Hör den Song in deiner Musik-App.">',
    '<span class="name"><span class="sr-only">In </span>Apple Music<span class="sr-only"> öffnen</span></span>',
    '<span class="name"><span class="sr-only">In </span>YouTube Music<span class="sr-only"> suchen</span></span>',
    '<nav class="music-apps" aria-label="Hören auf">',
    "Weitere Apps<span",
    'data-copy-failed="Kopieren fehlgeschlagen" data-copied="Kopiert" title="Link kopieren"',
    'data-copy-failed="Kopieren fehlgeschlagen" data-copied="Kopiert" data-flash-in="copy-said" aria-label="Link kopieren" title="Link kopieren"',
    'aria-label="Teilen" title="Teilen"',
    '<div class="save-offer" role="region" aria-label="Diese App merken" hidden>',
    "<p>Nächstes Mal direkt zu <span data-save-offer-name></span>? boppin-Links überspringen dann diese Seite.</p>",
    ">Ja, überspringen</a>",
    "data-save-offer-no>Jetzt nicht</button>",
    '<a href="/">Bop teilen</a>',
    'aria-label="boppin, Startseite"',
    '<a href="/privacy">Datenschutzerklärung und Nutzungsbedingungen</a>',
  ],
  saved: [
    '<p class="notice" role="status">Erledigt. In diesem Browser führen boppin-Links jetzt direkt zu Deezer. <a href="/change?id={id}" rel="nofollow">Rückgängig</a></p>',
    '<a href="/change?id={id}" rel="nofollow">Deezer nicht mehr automatisch öffnen</a>',
  ],
  opensHere: ['<p class="notice" role="status">Links öffnen sich für dich in Deezer.</p>'],
  stopped: ['<p class="notice" role="status">Links öffnen sich nicht mehr automatisch in Deezer.</p>'],
  preview: '<meta property="og:description" content="Hör den Song in deiner Musik-App.">',
} as const;
const ENGLISH = {
  page: [
    '<html lang="en">',
    '<meta name="description" content="Listen on the music app you use.">',
    '<meta property="og:description" content="Listen on the music app you use.">',
    '<span class="name"><span class="sr-only">Open in </span>Apple Music</span>',
    '<span class="name">YouTube Music<span class="sr-only"> search</span></span>',
    '<nav class="music-apps" aria-label="Listen on">',
    "More apps<span",
    'data-copy-failed="Couldn&#39;t copy" data-copied="Copied" title="Copy link"',
    'data-copy-failed="Couldn&#39;t copy" data-copied="Copied" data-flash-in="copy-said" aria-label="Copy link" title="Copy link"',
    'aria-label="Share" title="Share"',
    '<div class="save-offer" role="region" aria-label="Remember this app" hidden>',
    "<p>Go straight to <span data-save-offer-name></span> next time? boppin links will skip this page.</p>",
    ">Yes, skip it</a>",
    "data-save-offer-no>Not now</button>",
    '<a href="/">Share a bop</a>',
    'aria-label="boppin, home"',
    '<a href="/privacy">Privacy policy and terms</a>',
  ],
  saved: [
    '<p class="notice" role="status">Done. In this browser, boppin links now go straight to Deezer. <a href="/change?id={id}" rel="nofollow">Undo</a></p>',
    '<a href="/change?id={id}" rel="nofollow">Stop auto-opening Deezer</a>',
  ],
  opensHere: ['<p class="notice" role="status">Links open in Deezer for you.</p>'],
  stopped: ['<p class="notice" role="status">Links won&#39;t open in Deezer automatically any more.</p>'],
  preview: '<meta property="og:description" content="Listen on the music app you use.">',
} as const;
const ASKED = [
  ["de", GERMAN],
  ["en", ENGLISH],
  ["fr", ENGLISH],
  [null, ENGLISH],
] as const;

describe("the bop page's language", () => {
  it.each(ASKED)(
    "answers Accept-Language %s with the bop page and its notices in its language",
    async (language, expected) => {
      const { id, request } = await seeded();
      await expectSays(await request(`/s/${id}`, asking(language)), expected.page, id);
      await expectSays(await request(`/s/${id}?show=1&saved=deezer`, asking(language, SAVED)), expected.saved, id);
      await expectSays(await request(`/s/${id}?show=1`, asking(language, SAVED)), expected.opensHere, id);
      const undone = await request(`/change?id=${id}`, asking(language, SAVED));
      await expectSays(await request(undone.headers.get("Location")!, asking(language)), expected.stopped, id);
    },
  );

  it.each(ASKED)(
    "answers a Preview bot asking with Accept-Language %s with the link preview in its language",
    async (language, expected) => {
      const { id, request } = await seeded();
      const response = await request(`/s/${id}`, asking(language, { "User-Agent": PREVIEW_BOT }));
      await expectSays(response, [expected.preview], id);
    },
  );

  it("keeps the markdown of a bop page English for a reader who asks for German", async () => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`, asking("de", { Accept: "text/markdown" }));
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).toContain('\ndescription: "Listen on the music app you use."\n');
    expect(text).toContain("# Never Gonna Give You Up");
    expect(text).toContain("- Artist: Rick Astley");
    expect(text).toContain("## Listen on");
    expect(text).toContain("[YouTube Music](https://music.youtube.com/search?q=");
    expect(text).toContain(" (search)");
  });
});
