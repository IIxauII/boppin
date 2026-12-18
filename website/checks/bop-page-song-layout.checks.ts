import type { Page } from "@playwright/test";
import { COPY_LINK, PHONE_AND_DESKTOP, SHARE, expect, test, shareSheet } from "./pages";
import type { Song } from "./render";

const ALBUM = "Whenever You Need Somebody";
const firstMusicAppTop = (page: Page) =>
  page
    .locator("a.music-app")
    .first()
    .evaluate((a) => Math.round(a.getBoundingClientRect().top));

type Box = {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
};
type Layout = {
  readonly title: readonly Box[];
  readonly artist: readonly Box[];
  readonly album: readonly Box[];
  readonly textLeft: readonly number[];
  readonly titleWide: boolean;
  readonly copy: Box | null;
  readonly share: Box | null;
  readonly sideways: boolean;
};
// The song's lines are measured as drawn, each line of text, not as their elements' boxes, which
// span the whole column and so never overlap the buttons.
const songLayout = (page: Page): Promise<Layout> =>
  page.evaluate(
    // Playwright hands a DOMRect over as its toJSON().
    ({ copySelector, shareSelector }) => {
      const [title, artist, album] = [".title", ".artist", ".album"].map((selector) => {
        const element = document.querySelector(`.meta ${selector}`);
        if (!element) return [];
        const range = document.createRange();
        range.selectNodeContents(element);
        return [...range.getClientRects()];
      });
      const [copy, share] = [copySelector, shareSelector].map((selector) => {
        const found = document.querySelector(selector);
        return found && found.getClientRects().length > 0 ? found.getBoundingClientRect() : null;
      });
      return {
        title: title!,
        artist: artist!,
        album: album!,
        textLeft: [...document.querySelectorAll(".meta .title, .meta .artist, .meta .album")].map((e) =>
          Math.round(e.getBoundingClientRect().left),
        ),
        titleWide:
          document.querySelector(".meta .title")!.getBoundingClientRect().width ===
          document.querySelector(".meta")!.clientWidth,
        copy: copy ?? null,
        share: share ?? null,
        sideways: document.documentElement.scrollWidth > innerWidth,
      };
    },
    { copySelector: COPY_LINK, shareSelector: SHARE } as const,
  );
const textBottom = (layout: Layout) =>
  Math.max(...[...layout.title, ...layout.artist, ...layout.album].map((line) => line.bottom));
const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
function layoutFaults(layout: Layout) {
  const faults = [];
  const text = [...layout.title, ...layout.artist, ...layout.album];
  const besideLines = [...layout.artist, ...layout.album];
  if (layout.copy && besideLines.length > 0) {
    const linesMiddle =
      (Math.min(...besideLines.map((l) => l.top)) + Math.max(...besideLines.map((l) => l.bottom))) / 2;
    const buttonsMiddle = (layout.copy.top + layout.copy.bottom) / 2;
    if (Math.abs(buttonsMiddle - linesMiddle) > 3)
      faults.push(`the buttons' middle is at ${buttonsMiddle}, the lines' at ${linesMiddle}`);
  }
  for (const [name, button] of [
    ["Copy", layout.copy],
    ["Share", layout.share],
  ] as const) {
    if (!button) continue;
    if (Math.round(button.width) !== 48 || Math.round(button.height) !== 48)
      faults.push(`${name} is ${button.width}×${button.height}`);
    if (text.some((line) => overlaps(line, button))) faults.push(`${name} overlaps the text`);
  }
  if (layout.copy && layout.share && layout.copy.right > layout.share.left) faults.push("Share is not right of Copy");
  if (layout.sideways) faults.push("the page scrolls sideways");
  if (new Set(layout.textLeft).size !== 1) faults.push(`the lines start at ${layout.textLeft.join(", ")}`);
  return faults;
}

for (const viewport of PHONE_AND_DESKTOP) {
  test(`at ${viewport.width} px Copy then Share sit beside the artist and the album, centred on them, left-aligned lines, the first music app moves down no further than the song's lines grew by wrapping beside them, and no other button is on the page`, async ({
    openBopPage,
  }) => {
    const song = { album: ALBUM };
    const { page, problems } = await openBopPage({ looking: false, song, viewport, beforeLoad: shareSheet });
    const layout = await songLayout(page);
    const { copy, share } = layout;
    const beside =
      copy !== null &&
      share !== null &&
      [...layout.artist, ...layout.album].every((line) => line.right <= copy.left) &&
      share.top === copy.top;
    const withScript = await firstMusicAppTop(page);
    const otherButtons = await page.locator("main button:not(.round)").count();
    const noScript = await openBopPage({ looking: false, song, viewport, script: false });
    const withoutScript = await firstMusicAppTop(noScript.page);
    const bareLayout = await songLayout(noScript.page);
    // How far a line wraps beside the buttons depends on the font: with the CI runner's DejaVu Sans the
    // album takes two lines at 390 px, with a narrower font one. Only the buttons' own height may not push the music apps.
    const linesGrew = textBottom(layout) - textBottom(bareLayout);
    const musicAppsMoved = withScript - withoutScript;
    expect(
      { beside, titleWide: layout.titleWide, faults: layoutFaults(layout), otherButtons, problems },
      JSON.stringify(layout),
    ).toEqual({ beside: true, titleWide: true, faults: [], otherButtons: 0, problems: [] });
    expect(
      Math.abs(musicAppsMoved - linesGrew),
      JSON.stringify({ musicAppsMoved, linesGrew, withScript, withoutScript }),
    ).toBeLessThanOrEqual(1);
  });
}

const SONGS: [string, Song][] = [
  [
    "a long title, artist and album",
    {
      title: "Never Gonna Give You Up (Extended Disco Remix by Somebody With A Very Long Name)",
      artist: "Rick Astley, The Very Long Orchestra Of Somewhere, and Friends",
      album: "Whenever You Need Somebody (Deluxe Remastered Anniversary Edition, 2022)",
    },
  ],
  ["an unbroken word for an artist", { artist: "Rickastleyrickastleyrickastleyrickastley", album: ALBUM }],
  ["no album", { album: null }],
  ["an album and no artist", { artist: "", album: ALBUM }],
  ["neither artist nor album", { artist: "", album: null }],
];

for (const [name, song] of SONGS) {
  for (const viewport of PHONE_AND_DESKTOP) {
    test(`at ${viewport.width} px a song with ${name} lays out with no overlap, the buttons centred on the artist and album, and nothing sideways`, async ({
      openBopPage,
    }) => {
      const { page } = await openBopPage({ looking: false, song, viewport, beforeLoad: shareSheet });
      const layout = await songLayout(page);
      const shown = layout.copy !== null && layout.share !== null;
      const metaHolds = await page.locator(".meta").evaluate((meta) => {
        const box = meta.getBoundingClientRect();
        return [...meta.querySelectorAll(".pass-on button")].every((b) => {
          const r = b.getBoundingClientRect();
          return r.bottom <= box.bottom && r.top >= box.top;
        });
      });
      expect({ shown, metaHolds, faults: layoutFaults(layout) }, JSON.stringify(layout)).toEqual({
        shown: true,
        metaHolds: true,
        faults: [],
      });
    });
  }
}
