// PROTOTYPE, never merged. For the wayfinder ticket "Where do boppin's entries sit, and what do its
// settings offer?" (#237).
//
// Six artboards of one design canvas: where boppin's three entries sit in a music app's share sheet
// (facts, from the research on research/share-sheet-action-row and the simulator pictures of #235),
// three pairs of symbols for the two actions, and four different takes on what the boppin app's
// Settings offer about the entries. `node gen.mjs` writes `project/`, which is published as a
// claude.ai artifact; nothing here is the boppin app's code.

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
  down: `<path d="M6 9.5l6 6 6-6"/>`,
  up: `<path d="M6 14.5l6-6 6 6"/>`,
  right: `<path d="M9.5 6l6 6-6 6"/>`,
  back: `<path d="M14.5 6l-6 6 6 6"/>`,
  out: `<path d="M7 17L17 7M9 7h8v8"/>`,
  link: `<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>`,
  openApp: `<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M9.5 14.5l5-5M10.5 9.5h4v4"/>`,
  share: `<path d="M12 14.5V3.5M8.5 7L12 3.5 15.5 7"/><path d="M8 10.5H6.5a1.5 1.5 0 0 0-1.5 1.5v7a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H16"/>`,
  recordGlyph: `<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>`,
  recordArrow: `<circle cx="11" cy="13" r="7.5"/><circle cx="11" cy="13" r="2.6"/><path d="M16 8l5-5M17.5 3H21v3.5"/>`,
  find: `<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>`,
  compass: `<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>`,
  dots: `<circle cx="6" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18" cy="12" r="1.2" fill="currentColor"/>`,
  grip: `<path d="M5 9h14M5 12h14M5 15h14"/>`,
  cross: `<path d="M6 6l12 12M18 6L6 18"/>`,
  check: `<path d="M5 12.5l4.5 4.5L19 7.5"/>`,
  gear: `<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>`,
};
const icon = (name, size, color, width) => svg(ICONS[name], size, color, width);

const record = (size, extra = "") =>
  `<svg aria-hidden="true" viewBox="6 6 52 52" style="width: ${size}px; height: ${size}px; flex: none; ${extra}"><circle cx="32" cy="32" r="26" fill="#0b0b0b"/><g fill="none" stroke="#2a2a2a"><circle cx="32" cy="32" r="21"/><circle cx="32" cy="32" r="16"/></g><circle cx="32" cy="32" r="10" fill="#fff"/><path d="M32 24.5v3.5" stroke="#0b0b0b" stroke-width="1.6" stroke-linecap="round"/><circle cx="32" cy="32" r="1.8" fill="#0b0b0b"/></svg>`;

// The two actions' symbols, per pair. "system" is what the map's settled labels get from SF Symbols.
const PAIRS = {
  system: { share: "link", open: "openApp" },
  sheet: { share: "share", open: "openApp" },
  record: { share: "recordGlyph", open: "recordArrow" },
};
const SHARE = { icon: PAIRS.system.share, label: "Share boppin link", ours: true };
const OPEN = { icon: PAIRS.system.open, label: "Open in boppin", ours: true };

const musicApp = `<div aria-hidden="true" style="position: absolute; inset: 0; background: #efece7; display: flex; flex-direction: column; align-items: center; padding: 74px 40px 0; box-sizing: border-box; gap: 22px">
<div style="font-size: 13px; color: #5f5a52">Music app</div>
<div style="width: 322px; height: 322px; border-radius: 16px; background: #d3cec6"></div>
<div style="align-self: flex-start; width: 210px; height: 18px; border-radius: 9px; background: #b9b3aa"></div>
<div style="align-self: flex-start; width: 130px; height: 14px; border-radius: 7px; background: #cfcac2; margin-top: -10px"></div>
</div>`;
const dim = (alpha) => `<div style="position: absolute; inset: 0; background: rgba(0,0,0,${alpha})"></div>`;
const rule = `<div style="height: 1px; background: rgba(0,0,0,.12)"></div>`;
const RING = "box-shadow: 0 0 0 3px #f3f3f1, 0 0 0 6px #000;";

const songHeader = (close) =>
  `<div style="display: flex; align-items: center; gap: 16px"><div style="width: 58px; height: 58px; border-radius: 12px; background: #cfcac2; flex: none"></div><div style="display: flex; flex-direction: column; gap: 3px; flex: 1; min-width: 0"><div style="font-size: 16px; font-weight: 600; color: #000">Blade Runner Blues</div><div style="font-size: 14px; color: ${MUTED}">Vangelis</div></div>${close ? `<div style="width: 36px; height: 36px; border-radius: 50%; background: #e3e3df; display: flex; align-items: center; justify-content: center; flex: none">${icon("cross", 16, "#3a3a3a", 2)}</div>` : ""}</div>`;

const tile = (label, inner = "", bg = "#dcdcd8", ring = false) =>
  `<div style="width: 72px; display: flex; flex-direction: column; align-items: center; gap: 6px"><div style="width: 64px; height: 64px; border-radius: 16px; background: ${bg}; display: flex; align-items: center; justify-content: center; overflow: hidden; ${ring ? RING : ""}">${inner}</div><div style="font-size: 12px; color: #1a1a1a; font-weight: ${inner ? 600 : 400}">${label}</div></div>`;
const boppinTile = (ring) => tile("boppin", record(52), "#fff", ring);

const round = (a) =>
  `<div style="width: 76px; display: flex; flex-direction: column; align-items: center; gap: 6px"><div style="width: 64px; height: 64px; border-radius: 50%; background: #e3e3df; display: flex; align-items: center; justify-content: center; ${a.ring ? RING : ""}">${icon(a.icon, 27, a.ours ? INK : OTHER, a.ours ? 2 : 1.7)}</div><div style="font-size: 12px; color: #1a1a1a; text-align: center; line-height: 1.2; font-weight: ${a.ours ? 600 : 400}">${a.label}</div></div>`;
const appRow = (tiles) => `<div style="display: flex; justify-content: space-between">${tiles.join("")}</div>`;
const actionRow = (actions) => `<div style="display: flex; justify-content: space-between">${actions.map(round).join("")}</div>`;

const COPY = { icon: "copy", label: "Copy" };
const LYRICS = { icon: "lyrics", label: "Share Lyrics" };
const QUICK = { icon: "note", label: "Add to New Quick Note" };
const MORE = { icon: "down", label: "View More" };
const LESS = { icon: "up", label: "View Less" };

// The sheet as it opens on iOS 27: an inset panel over the lower half (drawn from the simulator
// pictures of #235 and the live test).
const halfSheet = (tiles, actions) =>
  `<div style="position: absolute; left: 10px; right: 10px; bottom: 10px; border-radius: 38px; background: #f3f3f1; box-shadow: 0 0 0 1px rgba(0,0,0,.06), 0 10px 40px rgba(0,0,0,.2); padding: 22px 22px 20px; box-sizing: border-box; display: flex; flex-direction: column; gap: 18px">
${songHeader(false)}
${rule}
${appRow(tiles)}
${rule}
${actionRow(actions)}
</div>`;

const listRow = (a, last) =>
  `<div style="display: flex; align-items: center; gap: 14px; padding: 0 16px; min-height: 46px; ${a.ring ? "outline: 3px solid #000; outline-offset: -3px; border-radius: 14px;" : ""}">${icon(a.icon, 22, a.ours ? INK : OTHER, a.ours ? 2 : 1.7)}<div style="flex: 1; font-size: 16px; color: #000; font-weight: ${a.ours ? 600 : 400}; ${last ? "" : ""}">${a.label}</div></div>`;
const listGroup = (rows) =>
  `<div style="border-radius: 22px; background: #e9e9e5; display: flex; flex-direction: column; padding: 4px 0">${rows.map((r, i) => listRow(r, i === rows.length - 1)).join("")}</div>`;
const pill = (label, ring) =>
  `<div style="align-self: center; font-size: 15px; color: #000; background: #e9e9e5; border-radius: 20px; padding: 10px 18px; ${ring ? "box-shadow: 0 0 0 3px #f3f3f1, 0 0 0 6px #000;" : ""}">${label}</div>`;

const OWN_A = { icon: "note", label: "Add to a Playlist" };
const OWN_B = { icon: "note", label: "Create Station" };
const AMAZON = { icon: "find", label: "Find products on Amazon" };
const ORION = { icon: "compass", label: "Open in Orion" };

// The sheet after View More: full height, the Favorites still in the row, every other action listed.
const fullSheet = (favorites, groups, editRing) =>
  `<div style="position: absolute; left: 0; right: 0; top: 62px; bottom: 0; background: #f3f3f1; border-radius: 40px 40px 0 0; box-sizing: border-box; padding: 22px 16px; display: flex; flex-direction: column; gap: 16px">
<div style="padding: 0 8px">${songHeader(true)}</div>
<div style="padding: 0 6px">${actionRow(favorites)}</div>
${groups.map(listGroup).join("\n")}
${pill("Edit Actions", editRing)}
</div>`;

const circle = (fill, sign) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" style="width: 24px; height: 24px; flex: none"><circle cx="12" cy="12" r="11" fill="${fill}"/><path d="${sign}" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>`;
const PLUS = circle("#1d7a36", "M12 7v10M7 12h10");
const MINUS = circle("#b3261e", "M7 12h10");
const toggle = (on) =>
  `<div style="width: 50px; height: 30px; border-radius: 15px; background: ${on ? "#1d7a36" : "#c9c9c5"}; position: relative; flex: none"><div style="position: absolute; top: 2px; ${on ? "right" : "left"}: 2px; width: 26px; height: 26px; border-radius: 50%; background: #fff"></div></div>`;
const editRow = (a, lead, trail) =>
  `<div style="display: flex; align-items: center; gap: 12px; padding: 0 14px; min-height: 52px"><div style="display: flex; border-radius: 50%; ${a.ring ? "box-shadow: 0 0 0 3px #e9e9e5, 0 0 0 6px #000;" : ""}">${lead}</div>${icon(a.icon, 22, a.ours ? INK : OTHER, a.ours ? 2 : 1.7)}<div style="flex: 1; font-size: 16px; color: #000; font-weight: ${a.ours ? 600 : 400}">${a.label}</div>${trail}</div>`;
const sectionLabel = (text) => `<div style="font-size: 13px; color: ${MUTED}; padding: 4px 14px 0">${text}</div>`;

// The Edit Actions screen, drawn from Apple's iPhone User Guide, not from a picture of it.
const editSheet = (favorites, others) =>
  `<div style="position: absolute; left: 0; right: 0; top: 62px; bottom: 0; background: #f3f3f1; border-radius: 40px 40px 0 0; box-sizing: border-box; padding: 18px 16px; display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; align-items: center; min-height: 44px"><div style="width: 70px"></div><div style="flex: 1; text-align: center; font-size: 17px; font-weight: 600; color: #000">Actions</div><div style="width: 70px; display: flex; justify-content: flex-end"><div style="font-size: 16px; font-weight: 600; color: #000; background: #e3e3df; border-radius: 20px; padding: 9px 14px">Done</div></div></div>
${sectionLabel("Favorites")}
<div style="border-radius: 22px; background: #e9e9e5; padding: 4px 0">${favorites.map((a) => editRow(a, MINUS, icon("grip", 22, "#8a8a8a"))).join("")}</div>
${sectionLabel("Music app")}
<div style="border-radius: 22px; background: #e9e9e5; padding: 4px 0">${[OWN_A, OWN_B].map((a) => editRow(a, PLUS, "")).join("")}</div>
${sectionLabel("Other actions")}
<div style="border-radius: 22px; background: #e9e9e5; padding: 4px 0">${others.map((a) => editRow(a, PLUS, toggle(true))).join("")}</div>
</div>`;

// boppin's own screens, drawn from the Screens references (ios-settings-light, ios-first-open-how-to-share-light).
const navBar = (title) =>
  `<div style="position: absolute; left: 16px; right: 16px; top: 62px; height: 44px; display: flex; align-items: center"><div style="width: 44px; height: 44px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 1px rgba(0,0,0,.1); display: flex; align-items: center; justify-content: center">${icon("back", 22, "#000", 2.2)}</div><div style="flex: 1; text-align: center; font-size: 17px; font-weight: 600; color: #000; margin-right: 44px">${title}</div></div>`;
const setRow = (label, value = "", trail = "", extra = "") =>
  `<div style="display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 0 20px; ${extra}"><div style="flex: 1; font-size: 17px; color: #000">${label}</div><div style="font-size: 17px; color: ${MUTED}">${value}</div>${trail}</div>`;
const CHEV = icon("right", 16, "#b0b0b0", 2.4);
const OUT = icon("out", 16, "#3a3a3a", 1.8);
const setGroup = (rows, ring) =>
  `<div style="background: #fff; border-radius: 26px; display: flex; flex-direction: column; ${ring ? "box-shadow: 0 0 0 3px #000;" : ""}">${rows.join(`<div style="height: 1px; background: rgba(0,0,0,.1); margin: 0 20px"></div>`)}</div>`;
const setFooter = (text) => `<div style="font-size: 13px; line-height: 1.4; color: ${MUTED}; padding: 0 20px; margin-top: -12px">${text}</div>`;
const setHeader = (text) => `<div style="font-size: 13px; color: ${MUTED}; padding: 0 20px; margin-bottom: -12px">${text}</div>`;
const settingsScreen = (title, groups) =>
  `<div style="position: absolute; inset: 0; background: #f2f2f7"></div>${navBar(title)}<div style="position: absolute; left: 16px; right: 16px; top: 150px; display: flex; flex-direction: column; gap: 34px">${groups.join("\n")}</div>`;
const ABOUT = setGroup([setRow("Privacy and terms", "", OUT), setRow("Source code", "", OUT), setRow("Version", "1.4.0 (31)")]);
const OPEN_LINKS = setGroup([setRow("Open links in", "Ask each time", CHEV)]);

const stepCircle = (name) =>
  `<div style="width: 44px; height: 44px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgba(0,0,0,.32); display: flex; align-items: center; justify-content: center; flex: none">${icon(name, 20, "#000", 1.9)}</div>`;
const step = (lead, text) =>
  `<div style="display: flex; align-items: center; gap: 16px">${lead}<div style="flex: 1; font-size: 17px; line-height: 1.3; color: #000">${text}</div></div>`;
const wide = (label, filled = true) =>
  `<button style="font: 600 17px/1 system-ui, sans-serif; min-height: 52px; border-radius: 12px; width: 100%; color: ${filled ? "#fff" : "#000"}; background: ${filled ? "#000" : "none"}; border: ${filled ? "0" : "1px solid rgba(0,0,0,.32)"}">${label}</button>`;
const slide = (title, body, button) =>
  `<div style="position: absolute; inset: 0; background: #d9d9de"></div><div style="position: absolute; left: 0; right: 0; top: 62px; bottom: 0; background: #fff; border-radius: 40px 40px 0 0; box-sizing: border-box; padding: 40px 20px 28px; display: flex; flex-direction: column; gap: 28px">
<div style="font-size: 34px; font-weight: 700; letter-spacing: -1.2px; line-height: 1.1; color: #000">${title}</div>
${body}
<div style="margin-top: auto">${wide(button)}</div>
</div>`;
const heading = (text) => `<div style="font-size: 19px; font-weight: 600; color: #000">${text}</div>`;
const body = (text, color = "#000") => `<div style="font-size: 17px; line-height: 1.35; color: ${color}">${text}</div>`;
const small = (text) => `<div style="font-size: 15px; line-height: 1.35; color: ${MUTED}">${text}</div>`;

// A piece of a drawn share sheet, scaled down, for a guide's picture.
const picture = (inner, height, scale, shift) =>
  `<div aria-hidden="true" style="position: relative; height: ${height}px; border-radius: 20px; overflow: hidden; background: #efece7; box-shadow: inset 0 0 0 1px rgba(0,0,0,.12); flex: none"><div style="position: absolute; left: 50%; top: 0; width: ${W}px; height: ${H}px; margin-left: -${W / 2}px; transform: translateY(${shift}px) scale(${scale}); transform-origin: top center">${inner}</div></div>`;
const dots = (at, of) =>
  `<div aria-hidden="true" style="display: flex; gap: 8px; justify-content: center">${Array.from({ length: of }, (_, i) => `<div style="width: 8px; height: 8px; border-radius: 50%; background: ${i === at ? "#000" : "#c9c9c5"}"></div>`).join("")}</div>`;
const guideStep = (at, pictureHtml, title, text, button) =>
  `<div style="position: absolute; inset: 0; background: #d9d9de"></div><div style="position: absolute; left: 0; right: 0; top: 62px; bottom: 0; background: #fff; border-radius: 40px 40px 0 0; box-sizing: border-box; padding: 28px 20px 28px; display: flex; flex-direction: column; gap: 20px">
${pictureHtml}
<div style="display: flex; flex-direction: column; gap: 8px"><div style="font-size: 24px; font-weight: 700; letter-spacing: -.6px; line-height: 1.15; color: #000">${title}</div>${body(text)}</div>
<div style="margin-top: auto; display: flex; flex-direction: column; gap: 18px">${dots(at, 3)}${wide(button)}</div>
</div>`;

const ring = (a) => ({ ...a, ring: true });
const TILES = [tile("Messages"), tile("Mail"), tile("Notes"), boppinTile(false)];
const FAVORITES = [COPY, LYRICS, QUICK];
const OTHERS = [AMAZON, ORION, SHARE, OPEN];

const pasteScreen = `<div style="position: absolute; inset: 0; background: #fff"></div>
<div style="position: absolute; right: 16px; top: 62px; width: 44px; height: 44px; border-radius: 50%; box-shadow: 0 0 0 1px rgba(0,0,0,.12); display: flex; align-items: center; justify-content: center">${icon("gear", 22, "#000")}</div>
<div style="position: absolute; left: 0; right: 0; top: 160px; text-align: center; font-size: 76px; font-weight: 800; letter-spacing: -4px; color: #000; line-height: 1">boppin</div>
<div style="position: absolute; left: 20px; right: 20px; top: 272px; height: 62px; border-radius: 16px; background: #f4f4f4; box-shadow: inset 0 0 0 1px rgba(0,0,0,.14); display: flex; align-items: center; padding: 0 20px; box-sizing: border-box; font-size: 17px; color: #767676">Paste a link or search</div>
<div aria-hidden="true" style="position: absolute; left: 96px; top: 340px; width: 440px; height: 440px">${record(440)}</div>`;

const boards = [
  {
    file: "Main.dc.html",
    title: "1 · Where the entries sit",
    phones: [
      [
        "The sheet as it opens",
        "The boppin tile sits in the app row. Where in the row is iOS's choice and the person's: on a phone with many apps it can start behind More. boppin's two actions are not up front. boppin's entries are drawn darker here so you can find them; on a phone they look like the rest.",
        musicApp + dim(0.25) + halfSheet(TILES, [...FAVORITES, MORE]),
      ],
      [
        "After View More",
        "Both actions are at the end of the action list, switched on from the install, under whatever symbol boppin gives them. Everything from other apps lands here too.",
        musicApp + dim(0.3) + fullSheet([...FAVORITES, LESS], [[OWN_A, OWN_B], OTHERS], false),
      ],
      [
        "Edit Actions",
        "Only here does an action get up front: the + moves it to Favorites, the switch hides it. No call opens this screen and none sets it. Drawn from Apple's guide, not from a picture.",
        musicApp + dim(0.3) + editSheet(FAVORITES, OTHERS),
      ],
      [
        "Once the person has pinned one",
        "Share boppin link is up front, in this music app. On iOS 27 Favorites are kept per app, so the person repeats it in each music app they share from.",
        musicApp + dim(0.25) + halfSheet(TILES, [COPY, SHARE, LYRICS, MORE]),
      ],
    ],
  },
  {
    file: "Symbols.dc.html",
    title: "2 · The two actions' symbols",
    phones: [
      [
        "S1 · Link and arrow",
        "System symbols: a chain link for Share boppin link, the arrow in an app's outline for Open in boppin. Says what each does; says nothing of boppin but the title.",
        musicApp + dim(0.3) + fullSheet([COPY, { ...SHARE, icon: PAIRS.system.share }, LESS], [[AMAZON, ORION, { ...SHARE, icon: PAIRS.system.share }, { ...OPEN, icon: PAIRS.system.open }]], false),
      ],
      [
        "S2 · Share arrow and arrow",
        "System symbols, as the side-by-side build had them: the share sheet's own arrow for Share boppin link. Reads as “share”, but it is the symbol the person tapped to get here.",
        musicApp + dim(0.3) + fullSheet([COPY, { ...SHARE, icon: PAIRS.sheet.share }, LESS], [[AMAZON, ORION, { ...SHARE, icon: PAIRS.sheet.share }, { ...OPEN, icon: PAIRS.sheet.open }]], false),
      ],
      [
        "S3 · The record",
        "boppin's record as a one-colour glyph, plain for Share boppin link and with an arrow for Open in boppin. Findable among other apps' actions; needs glyphs of boppin's own, and whether an action may carry one on iOS 26 and 27 is not confirmed.",
        musicApp + dim(0.3) + fullSheet([COPY, { ...SHARE, icon: PAIRS.record.share }, LESS], [[AMAZON, ORION, { ...SHARE, icon: PAIRS.record.share }, { ...OPEN, icon: PAIRS.record.open }]], false),
      ],
    ],
  },
  {
    file: "SettingsText.dc.html",
    title: "A · How to share says it all",
    phones: [
      ["Settings", "As today: one row. Nothing new to find.", settingsScreen("Settings", [OPEN_LINKS, setGroup([setRow("How to share")]), ABOUT])],
      [
        "How to share",
        "The sheet Settings opens today, which is also slide 1 of the First-open slides, rewritten for three entries: the tile first, the two actions as the faster way, and how to pin one, in words.",
        slide(
          "How to share",
          `<div style="display: flex; flex-direction: column; gap: 18px">${step(stepCircle("share"), "In your music app, tap Share.")}${step(stepCircle("dots"), "If it opens its own share screen, tap More there.")}${step(record(44), "Tap boppin, and send the link it gives you.")}</div>
<div style="display: flex; flex-direction: column; gap: 14px">${heading("Or from the actions")}${step(stepCircle("link"), "<b>Share boppin link</b> does the same.")}${step(stepCircle("openApp"), "<b>Open in boppin</b> shows the song in boppin.")}</div>
<div style="display: flex; flex-direction: column; gap: 8px">${heading("Keep one at the front")}${body("Tap View More, then Edit Actions at the end, and the + next to it. Once in each music app.")}</div>`,
          "Done",
        ),
      ],
    ],
  },
  {
    file: "SettingsPage.dc.html",
    title: "B · A Share sheet page, with one real setting",
    phones: [
      ["Settings", "A new row beside How to share.", settingsScreen("Settings", [OPEN_LINKS, setGroup([setRow("How to share"), setRow("Share sheet", "", CHEV)]), ABOUT])],
      [
        "Share sheet",
        "Each entry with where it sits and what it does, the one thing a person can set, and the way to the pinning steps.",
        settingsScreen("Share sheet", [
          setHeader("boppin's entries"),
          setGroup(
            [
              [record(36), "boppin", "With the apps. Makes the link and opens the share sheet for it."],
              [stepCircle("link"), "Share boppin link", "With the actions. Does the same."],
              [stepCircle("openApp"), "Open in boppin", "With the actions. Shows the song in boppin."],
            ].map(([lead, name, what]) => `<div style="display: flex; align-items: center; gap: 14px; padding: 12px 20px"><div style="width: 44px; display: flex; justify-content: center; flex: none">${lead}</div><div style="flex: 1; display: flex; flex-direction: column; gap: 2px"><div style="font-size: 17px; color: #000">${name}</div>${small(what)}</div></div>`),
          ),
          setGroup([setRow("Tapping boppin", "Shares the link", CHEV)]),
          setFooter("The actions always do what their names say."),
          setGroup([setRow("Keep an action at the front", "", CHEV)]),
        ]),
      ],
      [
        "Tapping boppin",
        "What the tile in the app row does. The one setting iOS leaves to boppin: which entries are offered, and where, is the person's to set in the share sheet.",
        settingsScreen("Tapping boppin", [
          setGroup([setRow("Shares the link", "", icon("check", 20, "#000", 2.4)), setRow("Opens the song in boppin")]),
          setFooter("Shares the link: boppin makes the link and opens the share sheet for it, without leaving your music app."),
        ]),
      ],
    ],
  },
  {
    file: "SettingsGuide.dc.html",
    title: "C · A guide with pictures",
    phones: [
      ["Settings", "A second row under How to share, which stays as it is.", settingsScreen("Settings", [OPEN_LINKS, setGroup([setRow("How to share"), setRow("Keep boppin at the front", "", "")]), ABOUT])],
      [
        "Step 1 of 3",
        "Each step is a drawing of the share sheet with the thing to tap ringed.",
        guideStep(0, picture(halfSheet(TILES, [...FAVORITES, ring(MORE)]), 360, 0.82, -392), "Share a song, then tap View More", "The actions are under the apps. View More shows all of them.", "Next"),
      ],
      [
        "Step 2 of 3",
        "The second step shows the end of the list and the Edit screen's +.",
        guideStep(1, picture(editSheet(FAVORITES, [AMAZON, ORION, ring(SHARE), OPEN]), 360, 0.82, -330), "Tap Edit Actions, then the +", "Edit Actions is at the end of the list. The + next to Share boppin link puts it with your Favorites.", "Next"),
      ],
      [
        "Step 3 of 3",
        "The last step shows the result, and says it is per music app.",
        guideStep(2, picture(halfSheet(TILES, [COPY, ring(SHARE), LYRICS, MORE]), 360, 0.82, -392), "It's at the front", "In this music app. Do the same in each music app you share from.", "Done"),
      ],
    ],
  },
  {
    file: "SettingsNudge.dc.html",
    title: "D · Asked once, at the right moment",
    phones: [
      ["Settings", "As today. Nothing is added to it.", settingsScreen("Settings", [OPEN_LINKS, setGroup([setRow("How to share")]), ABOUT])],
      [
        "The next open after a first share",
        "A card on boppin's first screen, shown once, like “next time?”: it knows the person has shared with the tile and offers the faster way.",
        pasteScreen +
          `<div style="position: absolute; left: 20px; right: 20px; bottom: 28px; background: #fff; border-radius: 12px; box-shadow: 0 0 0 1px #000; padding: 16px; display: flex; flex-direction: column; gap: 14px"><div style="display: flex; flex-direction: column; gap: 4px"><div style="font-size: 17px; font-weight: 600; color: #000">Share with one tap less?</div>${small("Put Share boppin link at the front of your music app's share sheet.")}</div><div style="display: flex; flex-direction: column; gap: 8px">${wide("Show me how")}${wide("Not now", false)}</div></div>`,
      ],
      [
        "Show me how",
        "The steps, in words or as C's pictures. Not now ends it for good; the steps stay reachable from How to share.",
        slide(
          "Keep boppin at the front",
          `<div style="display: flex; flex-direction: column; gap: 18px">${step(stepCircle("share"), "Share a song from your music app.")}${step(stepCircle("down"), "Tap View More, then Edit Actions at the end.")}${step(`<div style="width: 44px; display: flex; justify-content: center; flex: none">${PLUS}</div>`, "Tap the + next to <b>Share boppin link</b>.")}</div>${small("Your iPhone keeps this for each app: do the same in every music app you share from.")}`,
          "Done",
        ),
      ],
    ],
  },
];

const GAP = 40;
const PAD = 40;
const BOARD_H = 1150;
const widthOf = (b) => PAD * 2 + W * b.phones.length + GAP * (b.phones.length - 1);

const artboard = (b) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${b.title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{margin:0}
button{cursor:default}
b{font-weight:600}
</style>
</helmet>
<div style="width: ${widthOf(b)}px; height: ${BOARD_H}px; box-sizing: border-box; padding: ${PAD}px; display: flex; gap: ${GAP}px; background: #f7f7f5; font-family: system-ui, -apple-system, sans-serif">
${b.phones
  .map(
    ([name, caption, phone], i) => `<div style="width: ${W}px; display: flex; flex-direction: column; gap: 20px">
<div style="position: relative; width: ${W}px; height: ${H}px; flex: none; border-radius: 56px; overflow: hidden; background: #fff; box-shadow: 0 0 0 1px rgba(0,0,0,.2)">
${phone}
</div>
<div style="display: flex; flex-direction: column; gap: 4px; padding: 0 8px">
<div style="font-size: 16px; font-weight: 600; color: #000">${name}</div>
<div style="font-size: 15px; line-height: 1.4; color: #4a4a4a">${caption}</div>
</div>
</div>`,
  )
  .join("\n")}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${widthOf(b)},"height":${BOARD_H}}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
`;

const stickies = [
  "Facts, not a choice. boppin decides three things in a music app's sheet: whether an entry is offered for what is shared, its title, and its symbol.\n\nThe tile's place in the app row and an action's place up front are the person's (and iOS's, which fills free up-front slots itself: seen once in the Second share sheet on the simulator).\n\nNot confirmed on a phone: the Edit screen's exact look, and that both actions are offered in every music app's sheet.",
  "A choice: one pair. The titles are settled (Share boppin link, Open in boppin).\n\nS1 and S2 are system symbols, named in the action's Info.plist: documented.\n\nS3 needs two glyphs of boppin's own. Apple's 2019 talk says an action takes “SF Symbols or symbol images”; whether a custom one draws on iOS 26 and 27 needs a build.",
  "The smallest: no new screen, only new words in the sheet Settings already opens. The same screen is slide 1 of the First-open slides, so that changes with it.\n\nCost: texts in two languages and the screen's reference pictures.\n\nWeak spot: pinning is five taps in a system screen, told in one sentence.",
  "Settings explains the entries and holds the only setting boppin can really offer: what the tile does.\n\nCost: the setting has to reach the share entry (an App Group: a shared store between the boppin app and its extensions, a new entitlement), and a tile that opens boppin needs the undocumented call Open in boppin already rests on. With two actions beside it, the setting repeats what they do.\n\nWithout the setting, B is a longer A on a page of its own.",
  "The steps as pictures of the share sheet, the thing to tap ringed. Opened from Settings; the same pictures could replace slide 1.\n\nCost: boppin draws a system screen. iOS 26 redrew the sheet, so the drawings follow each redesign, in light and dark and two languages, and a music app's own sheet looks different again.\n\nStrong spot: the only take that shows where Edit Actions is.",
  "Nothing in Settings. boppin asks once, when the person has just shared with the tile, and offers the faster way.\n\nCost: the boppin app has to learn that the share entry was used (the same App Group as B), and the card is one more thing on the first screen, once.\n\nGoes with A or C: the card only leads to the steps; they still need a home.",
];

const boardsIndex = {};
const notes = {
  title: { x: 0, y: -420, text: "boppin in the share sheet: where its entries sit, and what Settings offers", kind: "title1", maxW: 1808 },
  how: {
    x: -560,
    y: -760,
    w: 460,
    size: "m",
    fill: "gray",
    text: "Row 1 is what iOS does with boppin's three entries. Row 2 is a pick of symbols. Rows A to D are four takes on what the boppin app's Settings offer; they can be mixed (D's card leading to C's pictures).\n\nNot drawn, because iOS offers none of it: a switch that turns an entry on or off, a button that opens Edit Actions, boppin pinning itself, and a practice share sheet inside boppin (Favorites are kept per app on iOS 27, so pinning there would not carry to the music app).\n\nGerman and dark mode are not drawn.",
  },
};
boards.forEach((b, i) => {
  const y = i * (BOARD_H + 120);
  boardsIndex[b.file] = { x: 0, y, w: widthOf(b), h: BOARD_H, title: b.title };
  notes[`about-${i}`] = { x: -560, y, w: 460, size: "m", fill: "gray", text: stickies[i] };
  writeFileSync(new URL(b.file, out), artboard(b));
});

writeFileSync(
  new URL("canvas.json", out),
  JSON.stringify(
    {
      v: 3,
      createdOnFiles: { v: 1, at: new Date().toISOString().replace(/\.\d+Z$/, "Z") },
      title: "boppin in the share sheet: where its entries sit, and what Settings offers",
      launch: { view: "canvas" },
      pages: [],
      boards: boardsIndex,
      order: boards.map((b) => b.file),
      notes,
      designSystems: [],
    },
    null,
    1,
  ),
);
