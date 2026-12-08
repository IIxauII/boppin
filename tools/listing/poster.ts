// The store listing's images as HTML pages, one per image, for Chromium to take: a poster strip of four with one
// record running across the first three (spec #54, the store listings prototype of #20). Pure, so the tests read
// what a page holds without a browser; make.ts renders them.
import type { Texts } from "@boppin/texts/listing";

/** The four images, in the store's order. Bop page and Song search are the iOS Screens run's pictures. */
export const IMAGES = ["share", "send", "pick", "search"] as const;
export type Image = (typeof IMAGES)[number];

export interface Size {
  width: number;
  height: number;
}

/** The pictures from the Screens run, and the drawn record and font, each a data: URL or SVG text. */
export interface Ingredients {
  /** The Bop page, light, with no status bar. */
  bopPage: string;
  /** Song search with "vangelis blade" typed, light, with no status bar. */
  songSearch: string;
  /** website/public/favicon.svg: the record, on its rounded white ground. */
  favicon: string;
  /** The headlines' and drawn screens' font, a woff2 data: URL. */
  font: string;
}

/**
 * Every length below is in units of a poster 330 wide, the prototype's, so each store size is the same poster
 * zoomed. The height follows the size: 717 for Apple's two, near enough the same shape.
 */
const WIDE = 330;

/**
 * A page that is one image, laid out for a viewport of `size` at a device pixel ratio of `scale`: Chromium's
 * screenshot of it is the image itself.
 */
export function posterPage({ image, size, scale, language, texts, ingredients }: { image: Image; size: Size; scale: number; language: string; texts: Texts; ingredients: Ingredients }): string {
  const zoom = size.width / scale / WIDE;
  const high = (size.height / size.width) * WIDE;
  const place = IMAGES.indexOf(image);
  const dark = image === "search";
  return `<!DOCTYPE html>
<html lang="${language}"><head><meta charset="utf-8"><style>
@font-face{font-family:Poster;src:url(${ingredients.font}) format("woff2-variations");font-weight:100 900}
*{box-sizing:border-box;margin:0}
html,body{background:${dark ? "#0b0b0b" : "#fff"}}
.poster{position:relative;width:${WIDE}px;height:${high}px;overflow:hidden;zoom:${zoom};font:400 14px/1.3 Poster,sans-serif;
  background:#fff;color:#0b0b0b;-webkit-font-smoothing:antialiased}
.poster.dark{background:#0b0b0b;color:#fff}
.headline{position:absolute;left:24px;right:20px;top:34px;font-size:52px;font-weight:800;line-height:.96;letter-spacing:-.05em}
.record{position:absolute;display:block}
.window{position:absolute;overflow:hidden;border-radius:18px;border:1px solid rgba(0,0,0,.28);background:#fff}
.dark .window{border-color:rgba(255,255,255,.36)}
.screen{position:absolute;left:0;top:0;width:${WIDE}px;transform-origin:0 0}
img.screen{display:block}
${DRAWN_STYLE}
</style></head><body>
<div class="poster${dark ? " dark" : ""}">${place < 3 ? record(place, high, ingredients.favicon) : ""}<div class="headline">${escape(HEADLINE[image](texts))}</div>${window(image, high, texts, ingredients)}</div>
</body></html>
`;
}

const HEADLINE: Record<Image, (texts: Texts) => string> = {
  share: (texts) => texts.listingShareHeadline,
  send: (texts) => texts.listingSendHeadline,
  pick: (texts) => texts.listingPickHeadline,
  search: (texts) => texts.listingSearchHeadline,
};

/**
 * One record across the first three images: each shows its own part, as if the three lay side by side with the
 * store's gap between them, so the strip reads as one. Its label stays below the bottom edge: at this size, the
 * label's mark and hole read as an exclamation mark.
 */
function record(place: number, high: number, favicon: string): string {
  const radius = 480;
  const step = WIDE + 12;
  const centre = { x: step + WIDE / 2 - place * step, y: high + 160 };
  // The favicon's record has a radius of 26 in its 64 wide box.
  const box = (radius * 64) / 26;
  return recordShapes(favicon).replace("<svg ", `<svg class="record" width="${box}" height="${box}" style="left:${centre.x - box / 2}px;top:${centre.y - box / 2}px" `);
}

/** The favicon without its rounded white ground. */
export function recordShapes(favicon: string): string {
  const grounds = favicon.match(/<rect\b[^>]*\/>/g) ?? [];
  if (grounds.length !== 1) throw new Error(`Expected the favicon to have one <rect>, its ground; it has ${grounds.length}.`);
  return favicon.replace(grounds[0]!, "");
}

/**
 * Each image's window onto its screen, in the same place on all four: under a headline of two lines, and ending
 * above the bottom, where the record shows as one band across the first three.
 */
const WINDOW = { top: 170, height: 410, scale: 0.72 };

/** The part of each screen the window shows: from this far down the screen. */
const FROM: Record<Image, number> = {
  // The sheet, and the music app under it.
  share: 141,
  // The chat's last messages.
  send: 141,
  // From the song's name to More apps: the music apps are what the image is about.
  pick: 200,
  // The wordmark, the words typed and the Suggestions.
  search: 120,
};

function window(image: Image, high: number, texts: Texts, ingredients: Ingredients): string {
  const { top, height, scale } = WINDOW;
  const width = Math.round(WIDE * scale);
  const left = (WIDE - width) / 2;
  const style = `transform:scale(${scale}) translateY(${-FROM[image]}px)`;
  const screen =
    image === "pick"
      ? `<img class="screen" style="${style}" src="${ingredients.bopPage}" alt="">`
      : image === "search"
        ? `<img class="screen" style="${style}" src="${ingredients.songSearch}" alt="">`
        : `<div class="screen drawn${image === "send" ? " chat" : ""}" style="${style};height:${high}px">${image === "share" ? shareSheet(ingredients.favicon) : chat(texts)}</div>`;
  return `<div class="window" style="left:${left}px;top:${top}px;width:${width}px;height:${height}px">${screen}</div>`;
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
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
