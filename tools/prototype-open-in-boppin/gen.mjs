// PROTOTYPE, never merged. For the wayfinder ticket "What does Open in boppin show on the way to the boppin
// app, and when the app doesn't open?" (#254).
//
// Five artboards of one design canvas: three ways from the tap on Open in boppin to the Bop page, what a
// failed open shows, and where a link that is no song link is refused. A, B and the failed open were also
// built (ios/PrototypeApp/) and run; the stickies say what the runs showed. `node gen.mjs` writes `project/`,
// which is published as a claude.ai artifact; nothing here is the boppin app's code. The share sheet and the
// Share card are drawn as in the prototypes for #236 and #237, boppin's own screens from the Screens
// references (ios-paste-box-light, ios-paste-box-refusal-light, ios-bop-page-maker-light).

import { mkdirSync, writeFileSync } from "node:fs";

const out = new URL("./project/", import.meta.url);
mkdirSync(out, { recursive: true });

const W = 402;
const H = 874;
const MUTED = "#6e6e6e";
const INK = "#000";
const OTHER = "#77736c";

const svg = (body, size = 24, color = "currentColor", width = 1.7) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" style="width: ${size}px; height: ${size}px; flex: none" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const ICONS = {
  copy: `<rect x="8.5" y="8.5" width="11" height="12" rx="2.5"/><path d="M15.5 5.5A2 2 0 0 0 13.5 3.5h-7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2"/>`,
  lyrics: `<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M8 9.5h8M8 12.5h5"/>`,
  note: `<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 12.5h8M8 16h4"/>`,
  back: `<path d="M14.5 6l-6 6 6 6"/>`,
  out: `<path d="M7 17L17 7M9 7h8v8"/>`,
  openApp: `<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M9.5 14.5l5-5M10.5 9.5h4v4"/>`,
  share: `<path d="M12 14.5V3.5M8.5 7L12 3.5 15.5 7"/><path d="M8 10.5H6.5a1.5 1.5 0 0 0-1.5 1.5v7a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H16"/>`,
  find: `<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>`,
  compass: `<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>`,
  cross: `<path d="M6 6l12 12M18 6L6 18"/>`,
  gear: `<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>`,
};
const icon = (name, size, color, width) => svg(ICONS[name], size, color, width);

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

// The music app's share sheet after View More: full height, a new app's actions at the end of the list.
const songHeader = `<div style="display: flex; align-items: center; gap: 16px"><div style="width: 58px; height: 58px; border-radius: 12px; background: #cfcac2; flex: none"></div><div style="display: flex; flex-direction: column; gap: 3px; flex: 1; min-width: 0"><div style="font-size: 16px; font-weight: 600; color: #000">Blade Runner Blues</div><div style="font-size: 14px; color: ${MUTED}">Vangelis</div></div><div style="width: 36px; height: 36px; border-radius: 50%; background: #e3e3df; display: flex; align-items: center; justify-content: center; flex: none">${icon("cross", 16, "#3a3a3a", 2)}</div></div>`;
const round = (a) =>
  `<div style="width: 76px; display: flex; flex-direction: column; align-items: center; gap: 6px"><div style="width: 64px; height: 64px; border-radius: 50%; background: #e3e3df; display: flex; align-items: center; justify-content: center">${icon(a.icon, 27, OTHER)}</div><div style="font-size: 12px; color: #1a1a1a; text-align: center; line-height: 1.2">${a.label}</div></div>`;
const listRow = (a) =>
  `<div style="display: flex; align-items: center; gap: 14px; padding: 0 16px; min-height: 46px; ${a.ring ? "outline: 3px solid #000; outline-offset: -3px; border-radius: 14px;" : ""}">${icon(a.icon, 22, a.ours ? INK : OTHER, a.ours ? 2 : 1.7)}<div style="flex: 1; font-size: 16px; color: #000; font-weight: ${a.ours ? 600 : 400}">${a.label}</div></div>`;
const listGroup = (rows) => `<div style="border-radius: 22px; background: #e9e9e5; display: flex; flex-direction: column; padding: 4px 0">${rows.map(listRow).join("")}</div>`;
const FAVORITES = [{ icon: "copy", label: "Copy" }, { icon: "lyrics", label: "Share Lyrics" }, { icon: "note", label: "Add to New Quick Note" }];
const OWN = [{ icon: "note", label: "Add to a Playlist" }, { icon: "note", label: "Create Station" }];
const SHARE = { icon: "share", label: "Share boppin link", ours: true };
const OPEN = { icon: "openApp", label: "Open in boppin", ours: true };
const shareSheet = (tapped) =>
  `<div style="position: absolute; left: 0; right: 0; top: 62px; bottom: 0; background: #f3f3f1; border-radius: 40px 40px 0 0; box-sizing: border-box; padding: 22px 16px; display: flex; flex-direction: column; gap: 16px">
<div style="padding: 0 8px">${songHeader}</div>
<div style="padding: 0 6px; display: flex; justify-content: space-between">${FAVORITES.map(round).join("")}</div>
${listGroup(OWN)}
${listGroup([{ icon: "find", label: "Find products on Amazon" }, { icon: "compass", label: "Open in Orion" }, SHARE, { ...OPEN, ring: tapped }])}
</div>`;
const underTheSheet = musicApp + dim(0.3);

// The Share card: boppin's own small card where the foot of the share sheet is, a quarter black behind it.
const card = (inner, style) =>
  `${dim(0.25)}<div style="position: absolute; left: 10px; right: 10px; bottom: 10px; border-radius: 38px; background: #fff; box-shadow: 0 10px 40px rgba(0,0,0,.2); box-sizing: border-box; ${style}">${inner}</div>`;
const ROW = "padding: 20px 20px 20px 22px; display: flex; align-items: center; gap: 16px";
const COLUMN = "padding: 26px 22px 22px; display: flex; flex-direction: column; gap: 20px";
const closeCorner = `<button aria-label="Close" style="flex: none; width: 44px; height: 44px; border-radius: 50%; border: 0; background: #ecece9; display: flex; align-items: center; justify-content: center">${cross}</button>`;
const waitingCard = (text, second = "") =>
  card(`${record(56)}<div style="flex: 1; display: flex; flex-direction: column; gap: 4px"><div style="font-size: 17px; font-weight: 600; color: ${MUTED}">${text}</div>${second ? `<div style="font-size: 15px; line-height: 1.3; color: ${MUTED}">${second}</div>` : ""}</div>${closeCorner}`, ROW);
const filled = (label) => `<button style="flex: 1; font: 500 15px/1 system-ui, sans-serif; color: #fff; background: #000; min-height: 48px; border-radius: 12px; border: 0">${label}</button>`;
const outlined = (label) => `<button style="flex: 1; font: 500 15px/1 system-ui, sans-serif; color: #000; background: none; min-height: 48px; border-radius: 12px; border: 1px solid rgba(0,0,0,.28)">${label}</button>`;
const refusedCard = (text, buttons) =>
  card(`<div style="font-size: 17px; line-height: 1.35; color: #000">${text}</div><div style="display: flex; gap: 10px">${buttons.join("")}</div>`, COLUMN);

// The boppin app's own screens. The way back is iOS's own link in the status bar, the only part of it drawn.
const backLink = `<div style="position: absolute; left: 30px; top: 30px; font-size: 12px; font-weight: 600; color: #000; display: flex; align-items: center; gap: 3px"><svg aria-hidden="true" viewBox="0 0 10 10" style="width: 8px; height: 8px"><path d="M8 1L2 5l6 4z" fill="#000"/></svg>{{t.musicApp}}</div>`;
const pasteScreen = (box, under = "") => `<div style="position: absolute; inset: 0; background: #fff"></div>${backLink}
<div style="position: absolute; right: 16px; top: 62px; width: 44px; height: 44px; border-radius: 50%; box-shadow: 0 0 0 1px rgba(0,0,0,.12); display: flex; align-items: center; justify-content: center">${icon("gear", 22, "#000")}</div>
<div style="position: absolute; left: 0; right: 0; top: 160px; text-align: center; font-size: 76px; font-weight: 800; letter-spacing: -4px; color: #000; line-height: 1">boppin</div>
<div aria-hidden="true" style="position: absolute; left: 96px; top: 340px; width: 440px; height: 440px">${record(440)}</div>
<div style="position: absolute; left: 20px; right: 20px; top: 272px; height: 62px; border-radius: 16px; background: #f4f4f4; box-shadow: inset 0 0 0 1px rgba(0,0,0,.14); display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 20px; box-sizing: border-box; font-size: 17px; overflow: hidden; white-space: nowrap">${box}</div>
${under}`;
const boppingBox = `<div style="color: #767676">{{t.placeholder}}</div><div style="font-weight: 600; color: ${MUTED}">{{t.bopping}}</div>`;
const refusedBox = `<div style="color: #000; margin-left: auto">tidal.com/browse/track/1784213</div>`;
const pasteRefusal = `<div style="position: absolute; left: 20px; right: 20px; top: 352px; border-radius: 16px; background: #fff; box-shadow: inset 0 0 0 1.5px #000; padding: 16px 18px; box-sizing: border-box; font-size: 17px; line-height: 1.3; color: #000; text-align: center">{{t.notASourceMusicApp}} {{t.pasteInstead}}</div>`;

const dot = (color) => `<div style="width: 24px; height: 24px; border-radius: 50%; background: ${color}; flex: none"></div>`;
const musicAppRow = (name, color, real) =>
  `<div style="display: flex; align-items: center; gap: 14px; min-height: 54px; padding: 0 16px; border-radius: 12px; box-shadow: inset 0 0 0 1px rgba(0,0,0,.28)">${dot(color)}<div style="flex: 1; font-size: 17px; font-weight: 600; color: #000">${name}</div>${icon(real ? "out" : "find", 18, "#5a5a5a", 1.8)}</div>`;
const bopPage = `<div style="position: absolute; inset: 0; background: #fff"></div>${backLink}
<div style="position: absolute; left: 16px; top: 62px; width: 44px; height: 44px; border-radius: 50%; box-shadow: 0 0 0 1px rgba(0,0,0,.12); display: flex; align-items: center; justify-content: center">${icon("back", 22, "#000", 2.2)}</div>
<div aria-hidden="true" style="position: absolute; left: 150px; top: 168px; width: 220px; height: 220px; border-radius: 50%; background: #0b0b0b"></div>
<div aria-hidden="true" style="position: absolute; left: 36px; top: 142px; width: 272px; height: 272px; border-radius: 6px; background: #f1f1f1; display: flex; align-items: center; justify-content: center"><div style="width: 228px; height: 228px; border-radius: 50%; box-sizing: border-box; border: 33px solid #0b0b0b; display: flex; align-items: center; justify-content: center"><div style="width: 14px; height: 14px; border-radius: 50%; background: #0b0b0b"></div></div></div>
<div style="position: absolute; left: 20px; right: 20px; top: 440px; display: flex; flex-direction: column; gap: 6px">
<div style="font-size: 34px; font-weight: 800; letter-spacing: -1.4px; line-height: 1.12; color: #000">Blade Runner Blues</div>
<div style="display: flex; align-items: center; gap: 10px"><div style="flex: 1; display: flex; flex-direction: column; gap: 2px"><div style="font-size: 19px; color: #000">Vangelis</div><div style="font-size: 15px; color: ${MUTED}">Blade Runner</div></div><div style="width: 48px; height: 48px; border-radius: 50%; background: #000; display: flex; align-items: center; justify-content: center">${icon("copy", 22, "#fff", 1.9)}</div><div style="width: 48px; height: 48px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgba(0,0,0,.3); display: flex; align-items: center; justify-content: center">${icon("share", 22, "#000", 1.9)}</div></div>
<div style="height: 1px; background: rgba(0,0,0,.14); margin: 12px 0 8px"></div>
<div style="display: flex; flex-direction: column; gap: 10px">${musicAppRow("Spotify", "#1a7f3c", true)}${musicAppRow("YouTube Music", "#c4161c", false)}${musicAppRow("Amazon Music", "#0b7a8a", false)}${musicAppRow("Apple Music", "#c2185b", false)}</div>
</div>`;

const overTheSheet = (inner) => underTheSheet + shareSheet(false) + inner;
const TAP = underTheSheet + shareSheet(true);

const variants = [
  {
    file: "Main.dc.html",
    title: "A · Nothing of boppin's on the way",
    phones: [
      ["The tap", "Open in boppin is at the end of the music app's action list, unless the person pinned it up front.", TAP],
      ["About a second", "Nothing changes: the share sheet stands as it was, while the action starts and asks iOS to open boppin.", underTheSheet + shareSheet(false)],
      ["In the boppin app", "iOS switches apps. The Paste box takes the link as a paste and says “bopping”. iOS's own link back to the music app is in the status bar.", pasteScreen(boppingBox)],
      ["The Bop page", "As after a paste. Back in the music app later, its share sheet is closed.", bopPage],
    ],
  },
  {
    file: "Card.dc.html",
    title: "B · The Share card says boppin is opening",
    phones: [
      ["The tap", "The same tap.", TAP],
      ["Held back to be seen", "The Share card says boppin is opening. Built as fast as A, it never came on screen: iOS switched apps before the action\u2019s view was up. To be seen, the open has to wait for the card.", overTheSheet(waitingCard("{{t.opening}}"))],
      ["In the boppin app", "The same as in A.", pasteScreen(boppingBox)],
      ["The Bop page", "The same as in A.", bopPage],
    ],
  },
  {
    file: "BopFirst.dc.html",
    title: "C · The Share card makes the bop, then boppin opens on the Bop page",
    phones: [
      ["The tap", "The same tap.", TAP],
      ["Bopping, in the music app", "The card makes the bop where Share boppin link makes it. The wait is spent here, not in boppin.", overTheSheet(waitingCard("{{t.bopping}}"))],
      ["Taking a while, 2 to 15 s", "The card's second line, as for the other two entries.", overTheSheet(waitingCard("{{t.bopping}}", "{{t.takingAWhile}}"))],
      ["The Bop page", "boppin opens straight on the Bop page; the Paste box never shows. Not what is settled: there the boppin app takes the link like a paste.", bopPage],
    ],
  },
  {
    file: "DidNotOpen.dc.html",
    title: "When the boppin app doesn't open",
    phones: [
      ["1 · Nothing at all", "The action ends. The share sheet closes and the person is back in the music app, with nothing saying why. What Firefox\u2019s actions do.", musicApp],
      ["2 · The Share card refuses, Close", "The card says boppin didn't open and what to do instead. Close ends it; the person is back in the music app.", overTheSheet(refusedCard("{{t.didNotOpen}}", [outlined("{{t.close}}")]))],
      ["3 · The Share card refuses, Try again and Close", "The same, with Try again, which asks iOS once more.", overTheSheet(refusedCard("{{t.didNotOpen}}", [filled("{{t.tryAgain}}"), outlined("{{t.close}}")]))],
    ],
  },
  {
    file: "NoSongLink.dc.html",
    title: "When what was shared is no song link",
    phones: [
      ["With A or B: the boppin app refuses", "boppin opens and its Paste box refuses, as for a paste, with the hint what to paste instead. The person has left the music app for it.", pasteScreen(refusedBox, pasteRefusal)],
      ["With C: the Share card refuses", "The card refuses as it does for the other two entries, without the hint. boppin never opens and the person stays in the music app.", overTheSheet(refusedCard("{{t.notASourceMusicApp}}", [outlined("{{t.close}}")]))],
    ],
  },
];

const GAP = 40;
const PAD = 40;
const BOARD_H = 1140;
const widthOf = (v) => PAD * 2 + W * v.phones.length + GAP * (v.phones.length - 1);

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
<div style="width: ${widthOf(v)}px; height: ${BOARD_H}px; box-sizing: border-box; padding: ${PAD}px; display: flex; gap: ${GAP}px; background: #f7f7f5; font-family: system-ui, -apple-system, sans-serif">
${v.phones
  .map(
    ([name, says, phone]) => `<div style="width: ${W}px; display: flex; flex-direction: column; gap: 20px">
<div style="position: relative; width: ${W}px; height: ${H}px; flex: none; border-radius: 56px; overflow: hidden; background: #fff; box-shadow: 0 0 0 1px rgba(0,0,0,.2)">
${phone}
</div>
<div style="display: flex; flex-direction: column; gap: 4px; padding: 0 8px">
<div style="font-size: 16px; font-weight: 600; color: #000">${name}</div>
<div style="font-size: 15px; line-height: 1.4; color: #4a4a4a">${says}</div>
</div>
</div>`,
  )
  .join("\n")}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"lang":{"editor":"enum","options":["en","de"],"default":"en"},"$preview":{"width":${widthOf(v)},"height":${BOARD_H}}}'>
class Component extends DCLogic {
renderVals() {
const texts = {
en: {
musicApp: "Music app",
placeholder: "Paste a link or search",
bopping: "bopping",
opening: "Opening boppin",
takingAWhile: "Your music app is taking a while.",
tryAgain: "Try again",
close: "Close",
didNotOpen: "boppin didn\\u2019t open. Open the boppin app and paste the song link there.",
notASourceMusicApp: "Tidal links can\\u2019t be converted yet.",
pasteInstead: "Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.",
},
de: {
musicApp: "Musik-App",
placeholder: "Link einfügen oder suchen",
bopping: "bopping",
opening: "boppin wird geöffnet",
takingAWhile: "Deine Musik-App braucht gerade etwas länger.",
tryAgain: "Noch mal versuchen",
close: "Schließen",
didNotOpen: "boppin hat sich nicht geöffnet. Öffne die boppin-App und füg den Songlink dort ein.",
notASourceMusicApp: "Links von Tidal lassen sich noch nicht umwandeln.",
pasteInstead: "Füg einen Songlink von Spotify, Apple Music, Deezer, Audiomack, QQ Music oder Bandcamp ein.",
},
};
return { t: texts[this.props.lang] ?? texts.en };
}
}
</script>
</body>
</html>
`;

// What the throwaway build on this branch showed, on GitHub's iOS 27.2 simulator (runs 48391475784, 48397443030 and 48405887912).
const stickies = [
  "Built and run. The action shows nothing, asks iOS to open boppin, and ends when iOS answers.\n\nWarm, 4 runs: the share sheet stood still for 0.9 to 1.3 s after the tap, then the app switch; the Paste box said bopping and the Bop page was up 2.4 to 4.6 s after the tap.\n\nCold, simulator only: 8 to 9 s of still share sheet while the action's process started, then 5 to 6 s of boppin's blank launch screen. A phone is unmeasured.",
  "Built and run as fast as A: the card never showed in the 2 opens filmed, and in a third the action's view was up only after boppin had the link. That view comes on screen about a second after the tap, and by then iOS is switching apps.\n\nSo this row needs the open held back until the card is up, about half a second more on every tap. It cannot cover the cold wait either: the card is the action's, and the action is what is starting.",
  "Built and run beside A, 6 warm shares of each, taking turns. Not what is settled: there the boppin app takes the link like a paste.\n\nTap to the bop made: 1.7 s handed the whole bop (1.1 to 5.3), 3.7 s handed its share ID to read again (1.9 to 18.2); A took 3.4 s (2.1 to 4.9). Cold, the same: 13 to 15 s.\n\nSame pieces as A in another order. The gap: a request boppin sends as it comes to the front left 1.3 s late on the simulator, the card's 0.2 s. A phone is unmeasured.\n\nGain: every refusal shows in the music app, and boppin opens on a finished Bop page.\n\nCost: the wait is spent in the music app, and Open in boppin differs from a paste.",
  "Built and run, with an address no app takes. iOS said no within 0.05 s in 11 of 12 calls (once 0.3 s), so the card was up as soon as the action was: 1.0 to 1.4 s after the tap.\n\nThe action can tell a refused open. It cannot tell an open iOS accepts and then drops; none was seen.\n\nTry again asked again and got the same no, as the build was made to. After Close, or with nothing shown, the share sheet is closed and the person is back in the music app.",
  "Only the Worker knows whether a link is a song link (checked: the boppin app holds no link patterns), so nothing sooner than a request can tell.\n\nWith A or B the boppin app asks, and refuses in its Paste box. With C the card asks, and refuses in the music app.\n\nShared words with no link in them: the Paste box (A, B) can take them as a Song search and show Suggestions. The card has no Suggestions, so C would refuse them.",
];

const build = () => {
  const boards = {};
  const notes = {
    title: { x: 0, y: -420, text: "Open in boppin: on the way to the boppin app, and when it doesn't open", kind: "title1", maxW: 2200 },
    how: {
      x: -560,
      y: -760,
      w: 460,
      size: "m",
      fill: "gray",
      text: "Three ways from the tap to the Bop page (A, B, C), then two questions that go with them: what a failed open shows, and where a link that is no song link is refused. Each row's Tweaks switch its texts to German.\n\nDrawn from the end of the action list, where a new app's action sits. Pinned up front, the same things happen over the half-height sheet.\n\nNew texts are drafts: “Opening boppin” and “boppin didn't open…”. Dark mode isn't drawn.",
    },
  };
  variants.forEach((v, i) => {
    const y = i * (BOARD_H + 120);
    boards[v.file] = { x: 0, y, w: widthOf(v), h: BOARD_H, title: v.title };
    notes[`about-${i}`] = { x: -560, y, w: 460, size: "m", fill: "gray", text: stickies[i] };
    writeFileSync(new URL(v.file, out), artboard(v));
  });
  writeFileSync(
    new URL("canvas.json", out),
    JSON.stringify(
      {
        v: 3,
        createdOnFiles: { v: 1, at: "2026-12-09T19:40:00Z" },
        title: "Open in boppin: on the way to the boppin app, and when it doesn't open",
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
};

build();
