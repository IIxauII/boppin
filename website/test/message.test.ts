import { describe, expect, it } from "vitest";
import { messagePage } from "../src/pages/message";
import { links, meta, pageOf, says, the } from "./page";
import { answered, askedInMarkdown, ORIGIN } from "./requests";

const LANGUAGES = [
  [
    "de",
    {
      title: "Diesen Link gibt es nicht · boppin",
      heading: "Diesen Link gibt es nicht",
      text: "Vielleicht ist ein Tippfehler drin. Einen neuen erstellst du in ein paar Sekunden.",
      description:
        "Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
      home: "boppin, Startseite",
      leadsOn: [["Songlink umwandeln", "/"]],
      footer: [["Datenschutzerklärung und Nutzungsbedingungen", "/privacy"]],
    },
  ],
  [
    "en",
    {
      title: "This link doesn't exist · boppin",
      heading: "This link doesn't exist",
      text: "It may have been mistyped. You can make a new one in a few seconds.",
      description: "Paste a song link or search for a song, get one short link that opens in every music app.",
      home: "boppin, home",
      leadsOn: [["Convert a song link", "/"]],
      footer: [["Privacy policy and terms", "/privacy"]],
    },
  ],
] as const;

describe("a message page", () => {
  it.each(LANGUAGES)("says everything in %s, and leads on to the landing page", async (language, expected) => {
    const page = await pageOf(answered(messagePage(language, "bopMissing")));
    expect(the(page, "html").getAttribute("lang")).toBe(language);
    expect({
      title: says(page, "title"),
      heading: says(page, "h1"),
      text: says(page, "main > p"),
      description: meta(page, "description"),
      home: the(page, "a.wordmark").getAttribute("aria-label"),
      leadsOn: links(the(page, "main")).filter(([said]) => said !== ""),
      footer: links(the(page, "footer.foot")),
    }).toEqual(expected);
    expect(the(page, "main a.btn.primary").getAttribute("href")).toBe("/");
  });

  it.each([
    ["pageMissing", 404, "404"],
    ["bopMissing", 404, "This link doesn't exist"],
    ["failed", 500, "Something went wrong"],
  ] as const)("for %s is answered with %i, and kept out of search results", async (name, status, heading) => {
    const response = answered(messagePage("en", name));
    expect(response.status).toBe(status);
    const page = await pageOf(response);
    expect([says(page, "h1"), meta(page, "robots")]).toEqual([heading, "noindex"]);
  });

  it("shows the record", async () => {
    const page = await pageOf(answered(messagePage("en", "pageMissing")));
    expect(the(page, ".deck").getAttribute("aria-hidden")).toBe("true");
    expect(the(page, ".deck > .disc[data-spin] > .platter > svg.disc-label").childNodes).toHaveLength(3);
  });

  it("keeps its markdown English for a German reader", async () => {
    const markdown = await askedInMarkdown(messagePage("de", "bopMissing"));
    expect(markdown).toContain(
      'description: "Paste a song link or search for a song, get one short link that opens in every music app."',
    );
    expect(markdown).toContain(
      `# This link doesn't exist\n\nIt may have been mistyped. You can make a new one in a few seconds.\n\n[Convert a song link](${ORIGIN}/)`,
    );
  });
});
