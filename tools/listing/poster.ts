// The store listing's images as HTML pages, one per image, for Chromium to take: a poster strip of four with one
// record running across the first three. Pure, so the tests read what a page holds without a browser.
import { TEXTS, type Language, type Texts } from "@boppin/texts/listing";
import { recordShapes } from "../icons.ts";

export const IMAGES = ["share", "send", "pick", "search"] as const;
export type Image = (typeof IMAGES)[number];

/** The boppin app whose Screens pictures an image shows. */
export type App = "ios" | "android";

export interface Size {
  readonly width: number;
  readonly height: number;
}

/**
 * The pictures from the Screens run, and the drawn record and font, each a data: URL or SVG text, with the app
 * whose run took the pictures.
 */
export interface Ingredients {
  /** Whose Screens run took the two pictures, which places them in the window. */
  readonly app: App;
  /** The Bop page, light, with no status bar. */
  readonly bopPage: string;
  /** Song search with "vangelis blade" typed, light, with no status bar. */
  readonly songSearch: string;
  /** website/public/favicon.svg: the record, on its rounded white ground. */
  readonly favicon: string;
  /** The headlines' and drawn screens' font, a woff2 data: URL. */
  readonly font: string;
}

/**
 * Every length below is in units of a poster 330 wide, the prototype's, so each store size is the same poster
 * zoomed. The height follows the size: 717 for Apple's two, near enough the same shape, and 587 for Play's.
 */
const WIDE = 330;
const TALL = 717;

interface Screen {
  readonly texts: Texts;
  readonly ingredients: Ingredients;
}

/** What sets each image apart. The fourth is dark and without the record, so the strip ends on it. */
const LAYOUTS: Record<
  Image,
  {
    headline: (texts: Texts) => string;
    dark: boolean;
    from: number | Record<App, number>;
    screen: (screen: Screen) => string;
  }
> = {
  share: {
    headline: (texts) => texts.listingShareHeadline,
    dark: false,
    // The sheet, and the music app under it.
    from: 141,
    screen: ({ ingredients }) => drawn("", shareSheet(ingredients.favicon)),
  },
  send: {
    headline: (texts) => texts.listingSendHeadline,
    dark: false,
    from: 141,
    screen: ({ texts }) => drawn(" chat", chat(texts)),
  },
  pick: {
    headline: (texts) => texts.listingPickHeadline,
    dark: false,
    // From the song's name to More apps: the music apps are what the image is about. Android's Bop page
    // sits lower in its picture than iOS's.
    from: { ios: 200, android: 227 },
    screen: ({ ingredients }) => picture(ingredients.bopPage),
  },
  search: {
    headline: (texts) => texts.listingSearchHeadline,
    dark: true,
    // The wordmark, the words typed and the Suggestions.
    from: { ios: 120, android: 165 },
    screen: ({ ingredients }) => picture(ingredients.songSearch),
  },
};

/**
 * Each image's window onto its screen, in the same place on all four: under a headline of two lines, and ending
 * above the bottom, where the record shows as one band across the first three. These are Apple's poster's.
 */
const WINDOW = { top: 170, height: 410, scale: 0.72 };
/** Below the window, to the bottom of Apple's poster. */
const BAND = TALL - WINDOW.top - WINDOW.height;

interface WindowPlace {
  readonly top: number;
  readonly height: number;
  readonly width: number;
  /** How much the screen, 330 wide, is shrunk to fill the window. */
  readonly scale: number;
}

/**
 * The window on a poster `high` tall. A shorter poster, Play's, takes half of the height it lacks from the window
 * and half from the band below it, and shrinks the window whole, so it shows as much of each screen as Apple's.
 */
function windowPlace(high: number): WindowPlace {
  const height = WINDOW.height - Math.max(0, TALL - high) / 2;
  const scale = (WINDOW.scale * height) / WINDOW.height;
  return { top: WINDOW.top, height, width: Math.round(WIDE * scale), scale };
}

/**
 * A page that is one image, laid out for a viewport of `size` at a device pixel ratio of `scale`: Chromium's
 * screenshot of it is the image itself.
 */
export function posterPage({
  image,
  size,
  scale,
  language,
  ingredients,
}: {
  readonly image: Image;
  readonly size: Size;
  readonly scale: number;
  readonly language: Language;
  readonly ingredients: Ingredients;
}): string {
  const zoom = size.width / scale / WIDE;
  const high = (size.height / size.width) * WIDE;
  const layout = LAYOUTS[image];
  const from = typeof layout.from === "number" ? layout.from : layout.from[ingredients.app];
  const place = windowPlace(high);
  const texts = TEXTS[language];
  return `<!DOCTYPE html>
<html lang="${language}"><head><meta charset="utf-8"><style>
@font-face{font-family:Poster;src:url(${ingredients.font}) format("woff2-variations");font-weight:100 900}
*{box-sizing:border-box;margin:0}
html,body{background:${layout.dark ? "#0b0b0b" : "#fff"}}
.poster{position:relative;width:${WIDE}px;height:${high}px;overflow:hidden;zoom:${zoom};font:400 14px/1.3 Poster,sans-serif;
  background:#fff;color:#0b0b0b;-webkit-font-smoothing:antialiased}
.poster.dark{background:#0b0b0b;color:#fff}
.headline{position:absolute;left:24px;right:20px;top:34px;font-size:52px;font-weight:800;line-height:.96;letter-spacing:-.05em}
.record{position:absolute;display:block}
.window{position:absolute;overflow:hidden;border-radius:18px;border:1px solid rgba(0,0,0,.28);background:#fff}
.dark .window{border-color:rgba(255,255,255,.36)}
.screen{position:absolute;left:0;top:0;width:${WIDE}px;transform-origin:0 0;transform:scale(${place.scale}) translateY(${-from}px)}
img.screen{display:block}
${DRAWN_STYLE}
</style></head><body>
<div class="poster${layout.dark ? " dark" : ""}">${layout.dark ? "" : record(IMAGES.indexOf(image), place.top + place.height, ingredients.favicon)}<div class="headline">${escape(layout.headline(texts))}</div>${window(place, layout.screen({ texts, ingredients }))}</div>
</body></html>
`;
}

/**
 * One record across the first three images: each shows its own part, as if the three lay side by side with the
 * store's gap between them, so the strip reads as one. Its label stays below the bottom edge: at this size, the
 * label's mark and hole read as an exclamation mark.
 */
function record(index: number, windowBottom: number, favicon: string): string {
  const radius = 480;
  const step = WIDE + 12;
  // As far below the window as on Apple's poster, so the same arc of it shows beside and under the window.
  const centre = { x: step + WIDE / 2 - index * step, y: windowBottom + BAND + 160 };
  // The favicon's record has a radius of 26 in its 64 wide box.
  const box = (radius * 64) / 26;
  return recordShapes(favicon).replace(
    "<svg ",
    `<svg class="record" width="${box}" height="${box}" style="left:${centre.x - box / 2}px;top:${centre.y - box / 2}px" `,
  );
}

function window({ top, height, width }: WindowPlace, screen: string): string {
  return `<div class="window" style="left:${(WIDE - width) / 2}px;top:${top}px;width:${width}px;height:${height}px">${screen}</div>`;
}

function picture(src: string): string {
  return `<img class="screen" src="${src}" alt="">`;
}

/** A screen drawn as tall as a phone's, Apple's poster's height, whatever the poster's shape. */
function drawn(kind: string, content: string): string {
  return `<div class="screen drawn${kind}" style="height:${TALL}px">${content}</div>`;
}

const SONG = "Blade Runner Blues";
const ARTIST = "Vangelis";

const DRAWN_STYLE = `
.drawn{display:flex;flex-direction:column;background:#fff;color:#0b0b0b;overflow:hidden}
.muted{color:#6e6e6e}
.cover{aspect-ratio:1;border-radius:4px;flex:none;
  background:radial-gradient(circle closest-side,#0b0b0b 0 5.2%,#fff 5.6% 60%,#0b0b0b 60.4% 84%,transparent 84.4%),#f2f2f2}
.player{display:grid;gap:12px;padding:56px 26px 0}
.player .cover{width:100%}
.player b{font-size:21px;letter-spacing:-.02em}
.dim{position:absolute;inset:0;background:rgba(0,0,0,.42)}
.sheet{position:absolute;left:6px;right:6px;bottom:6px;background:#fff;border-radius:26px;padding:16px;display:grid;gap:16px}
.item{display:flex;gap:12px;align-items:center}
.item .cover{width:46px}
.item div{display:grid}
.row{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;text-align:center;font-size:11px}
.row>div{display:grid;justify-items:center;align-content:start;gap:5px}
.row span{width:52px;height:52px;border-radius:13px;background:#e7e7e7;display:block;overflow:hidden}
.row.people span{border-radius:50%}
.row .boppin{background:#fff;outline:3px solid #0a5cff;outline-offset:2px}
.row .boppin svg{display:block;width:100%;height:100%}
.chat{justify-content:flex-end;gap:10px;padding:0 16px 18px}
.bubble{border-radius:18px;background:#e9e9eb;overflow:hidden}
.bubble.link{align-self:flex-end;width:250px}
.bubble.link .cover{border-radius:0;aspect-ratio:1.2}
.bubble.link div:last-child{display:grid;padding:10px 12px}
.bubble.reply{align-self:flex-start;padding:9px 13px;font-size:15px}
.field{min-height:40px;border:1px solid rgba(0,0,0,.14);border-radius:999px}
`;

/** The system's share sheet over a music app playing the song, with boppin the only app named. */
function shareSheet(favicon: string): string {
  const blank = "<div><span></span></div>";
  return `<div class="player"><div class="cover"></div><div><b>${SONG}</b><div class="muted">${ARTIST}</div></div></div>
<div class="dim"></div>
<div class="sheet"><div class="item"><div class="cover"></div><div><b>${SONG}</b><span class="muted">${ARTIST}</span></div></div>
<div class="row people">${blank.repeat(4)}</div>
<div class="row">${blank}<div><span class="boppin">${favicon.replace("<svg ", '<svg aria-hidden="true" ')}</span>boppin</div>${blank.repeat(2)}</div></div>`;
}

/** A chat: the bop sent as a link to boppin.de, and the friend's reply. */
function chat(texts: Texts): string {
  return `<div class="bubble link"><div class="cover"></div><div><b>${SONG}</b><span class="muted">${ARTIST}</span><span>boppin.de</span></div></div>
<div class="bubble reply">${escape(texts.listingChatReply)}</div>
<div class="field"></div>`;
}

function escape(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
