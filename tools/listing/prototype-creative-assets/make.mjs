// PROTOTYPE, throwaway, never for main: the store preview that settled #371 "App Store listing: a header and a
// search results image". It showed the two images in a mock store on a phone, as pull request #379 made them
// ("Now") and as five sketches, and the owner decided the listing gets neither.
// usage: node tools/listing/prototype-creative-assets/make.mjs <out-dir>, then open <out-dir>/index.html
// Needs Chromium (`mise run browsers`) and a fetched screenshots branch. The sketches are taken at half size and
// nothing checks them against Apple's safe area.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const out = process.argv[2];
if (out === undefined) throw new Error("usage: node tools/listing/prototype-creative-assets/make.mjs <out-dir>");
mkdirSync(out, { recursive: true });
const req = createRequire(join(root, "tools/package.json"));

// The set pull request #379 pushed: the two images as it made them, and the posters shown around them.
const SET = "listing/a24270614314d5b7581c62939d661f55e093caea";
const fromSet = (path, name) => writeFileSync(join(out, name), execFileSync("git", ["show", `origin/screenshots:${SET}/${path}`], { cwd: root, maxBuffer: 64 * 1024 * 1024 }));
fromSet("app-store-creative-assets/en-US/header-3840x1646.png", "header-now.png");
for (const [locale, lang] of [["en-US", "en"], ["de-DE", "de"]]) {
  fromSet(`app-store-creative-assets/${locale}/search-results-3840x2560.png`, `search-now-${lang}.png`);
  for (const n of [1, 2, 3, 4]) fromSet(`app-store/${locale}/${n}-1320x2868.png`, `poster-${lang}-${n}.png`);
}
copyFileSync(join(root, "ios/App/Assets.xcassets/AppIcon.appiconset/AppIcon.png"), join(out, "icon.png"));
copyFileSync(fileURLToPath(new URL("index.html", import.meta.url)), join(out, "index.html"));
const { chromium } = req("playwright");
const font = readFileSync(req.resolve("@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2")).toString("base64");
const record = readFileSync(join(root, "website/public/favicon.svg"), "utf8").replace(/<rect\b[^>]*\/>/, "");

const INK = "#0b0b0b";
const SEARCH = { w: 3840, h: 2560, safe: { x: 866, y: 795, w: 2108, h: 970 } };
const HEADER = { w: 3840, h: 1646 };

/** The favicon's record, radius `r`, around a centre. */
function recordAt(cx, cy, r) {
  const box = (r * 64) / 26;
  return record.replace("<svg ", `<svg class="abs" width="${box}" height="${box}" style="left:${cx - box / 2}px;top:${cy - box / 2}px" `);
}

// The posters' drawn screens, copied from tools/listing/poster.ts.
const DRAWN = `
.win{position:absolute;overflow:hidden;border:3px solid rgba(0,0,0,.28);background:#fff}
.screen{position:absolute;left:0;top:0;width:330px;height:717px;transform-origin:0 0}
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
const SONG = "Blade Runner Blues";
const ARTIST = "Vangelis";
const favicon = readFileSync(join(root, "website/public/favicon.svg"), "utf8");
const blank = "<div><span></span></div>";
const shareSheet = `<div class="player"><div class="cover"></div><div><b>${SONG}</b><div class="muted">${ARTIST}</div></div></div>
<div class="dim"></div>
<div class="sheet"><div class="item"><div class="cover"></div><div><b>${SONG}</b><span class="muted">${ARTIST}</span></div></div>
<div class="row people">${blank.repeat(4)}</div>
<div class="row">${blank}<div><span class="boppin">${favicon}</span>boppin</div>${blank.repeat(2)}</div></div>`;
const chat = (reply) => `<div class="bubble link"><div class="cover"></div><div><b>${SONG}</b><span class="muted">${ARTIST}</span><span>boppin.de</span></div></div>
<div class="bubble reply">${reply}</div>
<div class="field"></div>`;

function page({ w, h }, ground, body, css = "") {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Poster;src:url(data:font/woff2;base64,${font}) format("woff2-variations");font-weight:100 900}
*{box-sizing:border-box;margin:0}
html,body{background:${ground}}
.a{position:relative;width:${w}px;height:${h}px;overflow:hidden;zoom:.5;background:${ground};color:${INK};font:400 14px/1.3 Poster,sans-serif;-webkit-font-smoothing:antialiased}
.abs{position:absolute;display:block}
.h{position:absolute;font-weight:800;line-height:.96;letter-spacing:-.05em;white-space:nowrap}
${DRAWN}${css}</style></head><body><div class="a">${body}</div></body></html>`;
}

const TEXTS = {
  en: { share: ["Share", "a bop."], link: ["One link", "for every", "music app."], reply: "that's a bop!" },
  de: { share: ["Teilen."], link: ["Ein Link", "für jede", "Musik-App."], reply: "richtiger Bop!" },
};

/** Search, the flow: the headline, then the share sheet and the chat as two windows, on the posters' record. */
function searchFlow(lang) {
  const { safe } = SEARCH;
  const t = TEXTS[lang];
  const win = { w: 563, h: safe.h, scale: 563 / 330, from: 141 };
  const second = safe.x + safe.w - win.w;
  const first = second - 70 - win.w;
  const size = 290;
  const top = safe.y + (safe.h - t.share.length * size * 0.96) / 2;
  const window = (left, kind, content) =>
    `<div class="win" style="left:${left}px;top:${safe.y}px;width:${win.w}px;height:${win.h}px;border-radius:44px"><div class="screen drawn${kind}" style="transform:scale(${win.scale}) translateY(${-win.from}px)">${content}</div></div>`;
  return page(
    SEARCH,
    "#fff",
    `${recordAt(1920, 1740 + 2400, 2400)}<div class="h" style="left:${safe.x}px;top:${top}px;font-size:${size}px">${t.share.join("<br>")}</div>${window(first, "", shareSheet)}${window(second, " chat", chat(t.reply))}`,
  );
}

/** Search, the link: what boppin makes, a link in a chat, large on a dark ground, and a line that says what it does. */
function searchLink(lang) {
  const { safe } = SEARCH;
  const t = TEXTS[lang];
  const size = 230;
  const top = safe.y + (safe.h - t.link.length * size * 0.96) / 2;
  const column = { w: 780, x: safe.x + safe.w - 780 };
  return page(
    SEARCH,
    INK,
    `<div class="h" style="left:${safe.x}px;top:${top}px;font-size:${size}px;color:#fff">${t.link.join("<br>")}</div>
<div class="abs talk" style="left:${column.x}px;top:${safe.y}px;width:${column.w}px;height:${safe.h}px">
<div class="big link"><div class="cover"></div><div class="words"><b>${SONG}</b><span class="muted">${ARTIST}</span><span>boppin.de</span></div></div>
<div class="big reply">${t.reply}</div></div>`,
    `.talk{display:flex;flex-direction:column;justify-content:center;gap:34px;font-size:40px}
.big{border-radius:54px;background:#e9e9eb;overflow:hidden;color:${INK}}
.big.link{align-self:flex-end;width:640px}
.big.link .cover{border-radius:0;aspect-ratio:1.2;width:100%}
.big .words{display:grid;padding:26px 34px 30px;gap:2px}
.big .words b{font-size:48px;letter-spacing:-.02em}
.big.reply{align-self:flex-start;padding:24px 38px;font-size:44px}`,
  );
}

/** Search, on the label: the record fills the picture, and the headline is printed where its label is. */
function searchLabel(lang) {
  const t = TEXTS[lang];
  const [cx, cy, r] = [1920, 1280, 1750];
  const size = t.share.length > 1 ? 280 : 310;
  const rings = [0.93, 0.81, 0.69, 0.615, 0.53, 0.45].map((share) => `<circle cx="${cx}" cy="${cy}" r="${r * share}" fill="none" stroke="#2a2a2a" stroke-width="${share === 0.81 || share === 0.615 ? 40 : 8}"/>`).join("");
  return page(
    SEARCH,
    "#fff",
    `<svg class="abs" width="3840" height="2560" viewBox="0 0 3840 2560"><circle cx="${cx}" cy="${cy}" r="${r}" fill="${INK}"/>${rings}<circle cx="${cx}" cy="${cy}" r="${(r * 10) / 26}" fill="#fff"/></svg>
<div class="h" style="left:0;width:3840px;text-align:center;top:${cy - (t.share.length * size * 0.96) / 2}px;font-size:${size}px">${t.share.join("<br>")}</div>`,
  );
}

/** Header, grooves: a record far larger than the picture, so only its grooves cross it, with light across them. */
function headerGrooves() {
  const [cx, cy] = [1920, 3950];
  let rings = "";
  for (let r = 2250, i = 0; r < 4500; r += 30, i++) {
    // A song's end every so often: a flat band without grooves.
    if (i % 17 > 14) continue;
    rings += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${i % 2 ? "#242424" : "#1a1a1a"}" stroke-width="9"/>`;
  }
  return page(
    HEADER,
    INK,
    `<svg class="abs" width="3840" height="1646" viewBox="0 0 3840 1646">${rings}</svg><div class="abs sheen"></div>`,
    `.sheen{inset:0;background:conic-gradient(from -42deg at ${cx}px ${cy}px,transparent 0deg,rgba(255,255,255,.16) 19deg,transparent 31deg,transparent 52deg,rgba(255,255,255,.11) 66deg,transparent 80deg)}`,
  );
}

/** Header, a shelf: five sleeves across the picture, each with its record half out, boppin's own in the middle. */
function headerShelf() {
  const side = 480;
  const out = 220;
  const step = side + out + 30;
  const top = (HEADER.h - side) / 2;
  const first = (HEADER.w - (4 * step + side + out)) / 2;
  const covers = [
    `background:repeating-linear-gradient(45deg,${INK} 0 44px,#fff 44px 88px)`,
    `background:radial-gradient(circle at 50% 50%,#fff 0 28%,transparent 28.6%),#0a5cff`,
    `background:radial-gradient(circle closest-side,${INK} 0 5.2%,#fff 5.6% 60%,${INK} 60.4% 84%,transparent 84.4%),#fff`,
    `background:radial-gradient(circle,${INK} 0 16px,transparent 17px) 0 0/104px 104px,#fff`,
    `background:linear-gradient(${INK},${INK}) 50% 50%/46% 46% no-repeat,linear-gradient(#fff,#fff) 50% 50%/72% 72% no-repeat,#6e6e6e`,
  ];
  const sleeves = covers
    .map((cover, i) => {
      const left = first + i * step;
      return `${recordAt(left + side, top + side / 2, out)}<div class="abs sleeve" style="left:${left}px;top:${top}px;width:${side}px;height:${side}px;${cover}"></div>`;
    })
    .join("");
  return page(HEADER, "#f2f2f2", sleeves, `.sleeve{border-radius:10px;box-shadow:0 0 0 3px rgba(0,0,0,.16),18px 0 30px -14px rgba(0,0,0,.45)}`);
}

const shots = [
  ["search-flow-en", SEARCH, searchFlow("en")],
  ["search-flow-de", SEARCH, searchFlow("de")],
  ["search-link-en", SEARCH, searchLink("en")],
  ["search-link-de", SEARCH, searchLink("de")],
  ["search-label-en", SEARCH, searchLabel("en")],
  ["search-label-de", SEARCH, searchLabel("de")],
  ["header-grooves", HEADER, headerGrooves()],
  ["header-shelf", HEADER, headerShelf()],
];
const browser = await chromium.launch();
try {
  for (const [name, { w, h }, html] of shots) {
    const tab = await browser.newPage({ viewport: { width: w / 2, height: h / 2 }, deviceScaleFactor: 1 });
    await tab.setContent(html);
    await tab.evaluate("document.fonts.ready.then(() => true)");
    await tab.screenshot({ type: "png", path: join(out, `${name}.png`) });
    await tab.close();
    console.log(name);
  }
} finally {
  await browser.close();
}
