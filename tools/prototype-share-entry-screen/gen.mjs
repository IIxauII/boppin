// PROTOTYPE, never merged. For the wayfinder ticket "What does the share entry show when tapped?" (#236).
//
// Five options for the iOS share entry's screen, each drawn in the five states the share entry has
// today, as artboards of one design canvas: a row per option, a column per state. `node gen.mjs`
// writes `project/`, which is published as a claude.ai artifact; nothing here is the boppin app's code.
// The options are S1, S2, S4, S5 and S6 of docs/research/extension-screen-options.md on the branch
// research/extension-screen-options; the states are those of docs/research/share-entry-states.md
// on research/share-entry-states.

import { mkdirSync, writeFileSync } from "node:fs";

const out = new URL("./project/", import.meta.url);
mkdirSync(out, { recursive: true });

const W = 402;
const H = 874;
const MUTED = "#6e6e6e";

const record = (size, extra = "") =>
  `<svg aria-hidden="true" viewBox="6 6 52 52" style="width: ${size}px; height: ${size}px; flex: none; ${extra}"><circle cx="32" cy="32" r="26" fill="#0b0b0b"/><g fill="none" stroke="#2a2a2a"><circle cx="32" cy="32" r="21"/><circle cx="32" cy="32" r="16"/></g><circle cx="32" cy="32" r="10" fill="#fff"/><path d="M32 24.5v3.5" stroke="#0b0b0b" stroke-width="1.6" stroke-linecap="round"/><circle cx="32" cy="32" r="1.8" fill="#0b0b0b"/></svg>`;

const cross = `<svg aria-hidden="true" viewBox="0 0 16 16" style="width: 14px; height: 14px"><path d="M3 3l10 10M13 3L3 13" fill="none" stroke="#3a3a3a" stroke-width="2" stroke-linecap="round"/></svg>`;

const musicApp = `<div aria-hidden="true" style="position: absolute; inset: 0; background: #efece7; display: flex; flex-direction: column; align-items: center; padding: 74px 40px 0; box-sizing: border-box; gap: 22px">
<div style="font-size: 13px; color: #5f5a52">Music app</div>
<div style="width: 322px; height: 322px; border-radius: 16px; background: #d3cec6"></div>
<div style="align-self: flex-start; width: 210px; height: 18px; border-radius: 9px; background: #b9b3aa"></div>
<div style="align-self: flex-start; width: 130px; height: 14px; border-radius: 7px; background: #cfcac2; margin-top: -10px"></div>
<div style="width: 322px; height: 4px; border-radius: 2px; background: #cfcac2"></div>
<div style="display: flex; gap: 44px; align-items: center"><div style="width: 44px; height: 44px; border-radius: 50%; background: #cfcac2"></div><div style="width: 68px; height: 68px; border-radius: 50%; background: #a9a39a"></div><div style="width: 44px; height: 44px; border-radius: 50%; background: #cfcac2"></div></div>
</div>`;

const dim = (alpha) => `<div style="position: absolute; inset: 0; background: rgba(0,0,0,${alpha})"></div>`;

const systemSheet = (inner, style) =>
  `<div style="position: absolute; left: 0; right: 0; top: 62px; bottom: 0; background: #fff; border-radius: 40px 40px 0 0; box-sizing: border-box; ${style}">${inner}</div>`;

const outlined = (label) =>
  `<button style="font: 500 15px/1 system-ui, sans-serif; color: #000; background: none; min-height: 48px; padding: 0 20px; border-radius: 12px; border: 1px solid rgba(0,0,0,.28)">${label}</button>`;
const filled = (label) =>
  `<button style="font: 500 15px/1 system-ui, sans-serif; color: #fff; background: #000; min-height: 48px; padding: 0 20px; border-radius: 12px; border: 0">${label}</button>`;
const closeCorner = (style) =>
  `<button aria-label="Close" style="position: absolute; ${style}; width: 44px; height: 44px; border-radius: 50%; border: 0; background: #ecece9; display: flex; align-items: center; justify-content: center">${cross}</button>`;

const tile = (label, inner = "", bg = "#dcdcd8") =>
  `<div style="width: 72px; display: flex; flex-direction: column; align-items: center; gap: 6px"><div style="width: 64px; height: 64px; border-radius: 16px; background: ${bg}; display: flex; align-items: center; justify-content: center; overflow: hidden">${inner}</div><div style="font-size: 12px; color: #1a1a1a">${label}</div></div>`;
const action = (label) =>
  `<div style="width: 72px; display: flex; flex-direction: column; align-items: center; gap: 6px"><div style="width: 64px; height: 64px; border-radius: 50%; background: #e3e3df"></div><div style="font-size: 12px; color: #1a1a1a; text-align: center; line-height: 1.2">${label}</div></div>`;
const rule = `<div style="height: 1px; background: rgba(0,0,0,.12)"></div>`;

// The system's sheet for a link, as on iOS 27: an inset panel over the lower half. `song` puts the
// matched song in its header (UIActivityItemSource's activityViewControllerLinkMetadata).
const secondSheet = (song) => {
  const header = song
    ? `<div style="width: 58px; height: 58px; border-radius: 14px; background: #fff; display: flex; align-items: center; justify-content: center">${record(46)}</div><div style="display: flex; flex-direction: column; gap: 3px; min-width: 0"><div style="font-size: 16px; font-weight: 600; color: #000">Blade Runner Blues</div><div style="font-size: 14px; color: ${MUTED}">Vangelis · boppin.de</div></div>`
    : `<div style="width: 58px; height: 58px; border-radius: 14px; background: #fff; display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" viewBox="0 0 24 24" style="width: 26px; height: 26px"><circle cx="12" cy="12" r="9" fill="none" stroke="#8a8a8a" stroke-width="1.6"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" fill="none" stroke="#8a8a8a" stroke-width="1.6"/></svg></div><div style="font-size: 16px; color: ${MUTED}">boppin.de</div>`;
  return `<div style="position: absolute; left: 10px; right: 10px; bottom: 10px; border-radius: 38px; background: #f3f3f1; box-shadow: 0 0 0 1px rgba(0,0,0,.06), 0 10px 40px rgba(0,0,0,.2); padding: 22px 26px; box-sizing: border-box; display: flex; flex-direction: column; gap: 18px">
<div style="display: flex; align-items: center; gap: 18px">${header}</div>
${rule}
<div style="display: flex; justify-content: space-between">${tile("Messages")}${tile("Mail")}${tile("boppin", record(52), "#fff")}${tile("More")}</div>
${rule}
<div style="display: flex; gap: 14px">${action("Copy")}${action("Open in Safari")}${action("Add to Reading List")}</div>
</div>`;
};

const alert = (message, buttons) =>
  `<div style="position: absolute; left: 46px; right: 46px; top: 310px; border-radius: 34px; background: #f6f6f4; box-shadow: 0 10px 40px rgba(0,0,0,.25); padding: 26px 22px 20px; box-sizing: border-box; display: flex; flex-direction: column; gap: 8px">
<div style="font-size: 17px; font-weight: 600; color: #000">boppin</div>
<div style="font-size: 15px; line-height: 1.35; color: #1a1a1a">${message}</div>
<div style="display: flex; flex-direction: column; gap: 8px; margin-top: 14px">${buttons}</div>
</div>`;
const alertButton = (label, strong) =>
  `<button style="font: 500 16px/1 system-ui, sans-serif; min-height: 48px; border-radius: 24px; border: 0; color: ${strong ? "#fff" : "#000"}; background: ${strong ? "#000" : "#e2e2de"}">${label}</button>`;

const statusText = (text, weight = 600, color = MUTED, size = 17) =>
  `<div style="font-size: ${size}px; font-weight: ${weight}; color: ${color}; text-align: center; line-height: 1.3">${text}</div>`;

const variants = [
  {
    file: "Main.dc.html",
    title: "A · Today's card",
    states: [
      ["Bopping, 0 to 2 s", "The full-height card, the record turning in its middle, Close under it."],
      ["Taking a while, 2 to 15 s", "A second line appears under “bopping”. It goes away again when the bop is made."],
      ["Handing over", "The Second share sheet opens over the card. The card still says “bopping”, and Close is under the sheet. Its header shows only boppin.de."],
      ["Refused, can try again", "The record goes; the text, Try again and Close stand in the middle."],
      ["Refused", "The text and Close."],
    ],
    phones: [
      musicApp + dim(0.3) + systemSheet(`${record(120)}<div style="display: flex; flex-direction: column; gap: 8px">${statusText("{{t.bopping}}")}</div>${outlined("{{t.close}}")}`, "display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 24px 24px 60px"),
      musicApp + dim(0.3) + systemSheet(`${record(120)}<div style="display: flex; flex-direction: column; gap: 8px">${statusText("{{t.bopping}}")}${statusText("{{t.takingAWhile}}", 400, MUTED, 15)}</div>${outlined("{{t.close}}")}`, "display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 24px 24px 60px"),
      musicApp + dim(0.3) + systemSheet(`${record(120)}<div style="display: flex; flex-direction: column; gap: 8px">${statusText("{{t.bopping}}")}</div>${outlined("{{t.close}}")}`, "display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 24px 24px 60px") + secondSheet(false),
      musicApp + dim(0.3) + systemSheet(`${statusText("{{t.notAnswering}}", 400, "#000")}${filled("{{t.tryAgain}}")}${outlined("{{t.close}}")}`, "display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 24px 24px 60px"),
      musicApp + dim(0.3) + systemSheet(`${statusText("{{t.notASong}}", 400, "#000")}${outlined("{{t.close}}")}`, "display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 24px 24px 60px"),
    ],
  },
  {
    file: "ReworkedCard.dc.html",
    title: "B · Reworked card",
    states: [
      ["Bopping, 0 to 2 s", "The same system card, everything in its top half. Close is the ✕ in the corner, in every state."],
      ["Taking a while, 2 to 15 s", "The line appears under “bopping”; nothing else moves."],
      ["Handing over", "The card names the song it made, above the Second share sheet, which covers nothing."],
      ["Refused, can try again", "The record stays where it was and stops turning; the text and Try again are under it."],
      ["Refused", "The record, the text, and the ✕ to leave."],
    ],
    phones: (() => {
      const card = (inner) => musicApp + dim(0.3) + systemSheet(`${closeCorner("top: 16px; right: 16px")}${inner}`, "display: flex; flex-direction: column; align-items: center; gap: 24px; padding: 96px 40px 24px");
      return [
        card(`${record(120)}${statusText("{{t.bopping}}")}`),
        card(`${record(120)}<div style="display: flex; flex-direction: column; gap: 8px">${statusText("{{t.bopping}}")}${statusText("{{t.takingAWhile}}", 400, MUTED, 15)}</div>`),
        card(`${record(120)}<div style="display: flex; flex-direction: column; gap: 6px">${statusText("Blade Runner Blues", 600, "#000")}${statusText("Vangelis", 400, MUTED, 15)}<div style="font: 13px ui-monospace, Menlo, monospace; color: ${MUTED}; text-align: center; margin-top: 6px">boppin.de/s/Ab3dE9xZ</div></div>`) + secondSheet(false),
        card(`${record(120)}${statusText("{{t.notAnswering}}", 400, "#000")}${filled("{{t.tryAgain}}")}`),
        card(`${record(120)}${statusText("{{t.notASong}}", 400, "#000")}`),
      ];
    })(),
  },
  {
    file: "SmallCard.dc.html",
    title: "C · Small card of boppin's own",
    states: [
      ["Bopping, 0 to 2 s", "The music app stays on screen, dimmed. A small card of boppin's own sits where the share sheet was."],
      ["Taking a while, 2 to 15 s", "The line appears in the card."],
      ["Handing over", "The Second share sheet rises in the card's place and names the song in its header."],
      ["Refused, can try again", "The card grows to hold the text and both buttons."],
      ["Refused", "The text and Close."],
    ],
    phones: (() => {
      const card = (inner, style) => musicApp + dim(0.25) + `<div style="position: absolute; left: 10px; right: 10px; bottom: 10px; border-radius: 38px; background: #fff; box-shadow: 0 10px 40px rgba(0,0,0,.2); box-sizing: border-box; ${style}">${inner}</div>`;
      const row = "padding: 20px 20px 20px 22px; display: flex; align-items: center; gap: 16px";
      const column = "padding: 26px 22px 22px; display: flex; flex-direction: column; gap: 20px";
      const left = (text) => `<div style="font-size: 17px; line-height: 1.35; color: #000">${text}</div>`;
      const small = `<button aria-label="Close" style="flex: none; width: 44px; height: 44px; border-radius: 50%; border: 0; background: #ecece9; display: flex; align-items: center; justify-content: center">${cross}</button>`;
      return [
        card(`${record(56)}<div style="flex: 1; font-size: 17px; font-weight: 600; color: ${MUTED}">{{t.bopping}}</div>${small}`, row),
        card(`${record(56)}<div style="flex: 1; display: flex; flex-direction: column; gap: 4px"><div style="font-size: 17px; font-weight: 600; color: ${MUTED}">{{t.bopping}}</div><div style="font-size: 15px; line-height: 1.3; color: ${MUTED}">{{t.takingAWhile}}</div></div>${small}`, row),
        musicApp + dim(0.25) + secondSheet(true),
        card(`${left("{{t.notAnswering}}")}<div style="display: flex; gap: 10px"><button style="flex: 1; font: 500 15px/1 system-ui, sans-serif; color: #fff; background: #000; min-height: 48px; border-radius: 12px; border: 0">{{t.tryAgain}}</button><button style="flex: 1; font: 500 15px/1 system-ui, sans-serif; color: #000; background: none; min-height: 48px; border-radius: 12px; border: 1px solid rgba(0,0,0,.28)">{{t.close}}</button></div>`, column),
        card(`${left("{{t.notASong}}")}<button style="font: 500 15px/1 system-ui, sans-serif; color: #000; background: none; min-height: 48px; border-radius: 12px; border: 1px solid rgba(0,0,0,.28)">{{t.close}}</button>`, column),
      ];
    })(),
  },
  {
    file: "Nothing.dc.html",
    title: "D · Nothing of boppin's",
    states: [
      ["Bopping, 0 to 2 s", "The share sheet has closed. The music app is dimmed and takes no taps; nothing else shows."],
      ["Taking a while, 2 to 15 s", "Still nothing, for up to 15 s, and no way to leave."],
      ["Handing over", "The Second share sheet opens and names the song in its header."],
      ["Refused, can try again", "A system alert with the text, Close and Try again."],
      ["Refused", "A system alert with the text and Close."],
    ],
    phones: [
      musicApp + dim(0.18),
      musicApp + dim(0.18),
      musicApp + dim(0.25) + secondSheet(true),
      musicApp + dim(0.3) + alert("{{t.notAnswering}}", alertButton("{{t.tryAgain}}", true) + alertButton("{{t.close}}")),
      musicApp + dim(0.3) + alert("{{t.notASong}}", alertButton("{{t.close}}", true)),
    ],
  },
  {
    file: "SheetAtOnce.dc.html",
    title: "E · Second share sheet at once",
    states: [
      ["Bopping, 0 to 2 s", "The Second share sheet is up at the tap, before the short link exists. Its header can't name the song yet."],
      ["Taking a while, 2 to 15 s", "Nothing changes. The person may already have picked a chat, which then waits for the link; the system shows no progress."],
      ["Handing over", "Nothing changes here either: the link goes to whatever was picked. What that app shows meanwhile is not known."],
      ["Refused, can try again", "Only after a chat was picked: an alert over the music app. Try again opens the sheet once more."],
      ["Refused", "Only after a chat was picked: the text and Close."],
    ],
    phones: [
      musicApp + dim(0.25) + secondSheet(false),
      musicApp + dim(0.25) + secondSheet(false),
      musicApp + dim(0.25) + secondSheet(false),
      musicApp + dim(0.3) + alert("{{t.notAnswering}}", alertButton("{{t.tryAgain}}", true) + alertButton("{{t.close}}")),
      musicApp + dim(0.3) + alert("{{t.notASong}}", alertButton("{{t.close}}", true)),
    ],
  },
];

const GAP = 40;
const PAD = 40;
const BOARD_W = PAD * 2 + W * 5 + GAP * 4;
const BOARD_H = 1120;

const artboard = (v) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${v.title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{margin:0}
button{cursor:default}
</style>
</helmet>
<div style="width: ${BOARD_W}px; height: ${BOARD_H}px; box-sizing: border-box; padding: ${PAD}px; display: flex; gap: ${GAP}px; background: #f7f7f5; font-family: system-ui, -apple-system, sans-serif">
${v.phones
  .map(
    (phone, i) => `<div style="width: ${W}px; display: flex; flex-direction: column; gap: 20px">
<div style="position: relative; width: ${W}px; height: ${H}px; flex: none; border-radius: 56px; overflow: hidden; background: #fff; box-shadow: 0 0 0 1px rgba(0,0,0,.2)">
${phone}
</div>
<div style="display: flex; flex-direction: column; gap: 4px; padding: 0 8px">
<div style="font-size: 16px; font-weight: 600; color: #000">${i + 1} · ${v.states[i][0]}</div>
<div style="font-size: 15px; line-height: 1.4; color: #4a4a4a">${v.states[i][1]}</div>
</div>
</div>`,
  )
  .join("\n")}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"lang":{"editor":"enum","options":["en","de"],"default":"en"},"$preview":{"width":${BOARD_W},"height":${BOARD_H}}}'>
class Component extends DCLogic {
renderVals() {
const texts = {
en: {
bopping: "bopping",
takingAWhile: "Your music app is taking a while.",
tryAgain: "Try again",
close: "Close",
notAnswering: "A music service isn't answering right now. Try again in a minute.",
notASong: "boppin converts single songs for now, not albums, playlists or artists.",
},
de: {
bopping: "bopping",
takingAWhile: "Deine Musik-App braucht gerade etwas länger.",
tryAgain: "Noch mal versuchen",
close: "Schließen",
notAnswering: "Ein Musikdienst antwortet gerade nicht. Versuch es in einer Minute noch mal.",
notASong: "boppin wandelt bisher nur einzelne Songs um, keine Alben, Playlists oder Künstler.",
},
};
return { t: texts[this.props.lang] ?? texts.en };
}
}
</script>
</body>
</html>
`;

const stickies = [
  "What ships today (option S1 of the research). The sheet is the system's and full height only; all inside it is boppin's.\n\nStanding: documented.\n\nRough edges: the second line comes at 2 s and goes at the hand-over; the card says “bopping” under a finished share; Close ends up under the Second share sheet.",
  "The same system sheet, redrawn inside (S2): one layout for every state, kept in the top half so the Second share sheet covers none of it; the ✕ replaces Close; the song shows once it is made.\n\nStanding: documented. Nothing to confirm on a phone first.\n\nCost: still a full white card for a wait that is mostly about a second.",
  "The share entry goes full screen and see-through; boppin draws a small card of its own (S4). Firefox's share entry works like this.\n\nStanding: the full-screen key is documented for actions only; for a share entry an Apple engineer calls it possible, not recommended.\n\nRisk: other developers report iOS 26 turns a see-through share sheet white. No system swipe-down. Needs a throwaway build before the spec can rest on it.",
  "The base of C with nothing drawn (S5): the share sheet closes, then the Second share sheet opens. Refusals are system alerts.\n\nStanding and risk: as C.\n\nThe wait has no sign and no way out for up to 15 s. On the simulator a warm bop was answered 0.2 to 0.7 s after it was asked; from a phone it is unmeasured.",
  "The Second share sheet opens at the tap with a placeholder; the short link is made after a chat is picked (S6, UIActivityItemProvider: documented, untried here).\n\nRisk: the system shows no progress while the chat waits; a refusal can only come after the pick; what the header and the chat apps show meanwhile is unknown. Needs a throwaway build.",
];

const boards = {};
const notes = {
  title: { x: 0, y: -420, text: "Share entry: what it shows when tapped", kind: "title1", maxW: BOARD_W },
  how: {
    x: -560,
    y: -760,
    w: 460,
    size: "m",
    fill: "gray",
    text: "A row per option, a column per state the share entry has today. Each row's Tweaks switch its texts to German.\n\nIn C and D the Second share sheet's header names the song: the app can hand the sheet a title and a picture for the link (documented, iOS 13 and up). A and B could do the same.\n\nNot drawn: a see-through “glass” card (S3). It rests on changing UIKit's own views, and a full-height sheet is the opaque kind anyway. Dark mode isn't drawn either.",
  },
};
variants.forEach((v, i) => {
  const y = i * (BOARD_H + 120);
  boards[v.file] = { x: 0, y, w: BOARD_W, h: BOARD_H, title: v.title };
  notes[`about-${i}`] = { x: -560, y, w: 460, size: "m", fill: "gray", text: stickies[i] };
  writeFileSync(new URL(v.file, out), artboard(v));
});

writeFileSync(
  new URL("canvas.json", out),
  JSON.stringify(
    {
      v: 3,
      createdOnFiles: { v: 1, at: new Date().toISOString().replace(/\.\d+Z$/, "Z") },
      title: "Share entry: what it shows when tapped",
      launch: { view: "canvas" },
      pages: [],
      boards,
      order: variants.map((v) => v.file),
      notes,
      designSystems: [],
    },
    null,
    1,
  ),
);
