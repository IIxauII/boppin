// The website's tests run no browser, so this is the only place the bop page's and the
// landing page's scripts run before a deploy. Playwright routes stand in for the socket,
// the links endpoint, the paste and suggest endpoints, and every address outside the site.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright";

// src/ imports without file extensions, the way the Worker bundler wants, which Node can't load.
// keepNames as the Worker's bundler has it, since a page script inlines the source of a function.
const bundleDir = mkdtempSync(join(tmpdir(), "page-checks-"));
const bundle = join(bundleDir, "render.mjs");
await build({ entryPoints: [new URL("./render.ts", import.meta.url).pathname], bundle: true, format: "esm", platform: "node", keepNames: true, outfile: bundle, logLevel: "warning" });
const { render, renderLanding, renderPasteFailed, renderPasted, renderRefused, renderSuggestions, SUGGESTED_ROWS, ID, PAGE, ARRIVAL, LIVE, LINKS, wire, APPLE_LINK, TIDAL_LINK, EVERY_MUSIC_APP_FOUND } = await import(pathToFileURL(bundle).href);
rmSync(bundleDir, { recursive: true });

const APPLE = APPLE_LINK.url;
const APPLE_FOUND = wire.found([APPLE_LINK]);

let failed = false;
const check = (name, passed, detail = "") => {
  if (!passed) failed = true;
  console.log(`[${passed ? "PASS" : "FAIL"}] ${name}${detail ? `: ${detail}` : ""}`);
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Reads until `read()` gives `want` or ten seconds are over, far longer than a slow runner needs, and gives back the last value read. */
async function settled(read, want) {
  const end = Date.now() + 10_000;
  let got = await read();
  while (got !== want && Date.now() < end) {
    await wait(25);
    got = await read();
  }
  return got;
}

// A clock the check moves by hand, so a wait of the page's script is exact and takes no real time:
// `installClock` before the page loads, `stopClock` once it has, and from then on the page's timers
// and frames run only in `page.clock.runFor`. CSS animations and the clipboard keep to real time.
const installClock = (context) => context.clock.install();
const stopClock = (page) => page.clock.pauseAt(Date.now() + 1000);
/** Longer than the record takes to reach any speed and straighten, and a nudge to fade. */
const RECORD_SETTLES = 12_000;
const CLIPBOARD_ALLOWED = ["clipboard-read", "clipboard-write"];
const clipboard = (page) => page.evaluate(() => navigator.clipboard.readText());
// A clicked music app button opens its music app in a new tab, and Auto-open goes to one: no check may reach a real one.
const noOutsideAddress = (context) => context.route((url) => url.hostname !== "boppin.test", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>A music app</title>" }));
const COPY_LINK = ".pass-on [data-copy]";
const copyLinkSays = (page) => page.locator("#copy-said").textContent();
const coverSays = (page) => page.locator(".cover .copied").textContent();
const recordIsOut = (page) => page.$eval(".cover", (cover) => cover.classList.contains("spinning"));
const BOP_BUTTON = "form.convert button[type=submit]";
/** The speed in rpm of each turning the script runs on a record's platter: one, once the script took the record over. */
const turning = (page, platter) => page.$eval(platter, (element) => element.getAnimations().map((animation) => animation.playbackRate));

const browser = await chromium.launch();

/**
 * `socket(ws, seen)` plays the Bop's object; `socket: null` leaves the socket unrouted, so it fails
 * to open. `links` are the links LINKS answers. `beforeLoad(context)` runs before the page loads.
 * `everyMusicAppASearch` renders a search link for every Catalog music app, and `song` another title, artist or album.
 */
async function open({ cookie = null, looking = true, country = null, script = true, everyMusicAppASearch = false, song = {}, viewport = { width: 390, height: 844 }, reducedMotion = "no-preference", colorScheme = "light", permissions = [], socket, links = [], beforeLoad }) {
  const context = await browser.newContext({ reducedMotion, colorScheme, permissions, javaScriptEnabled: script, viewport });
  await noOutsideAddress(context);
  await beforeLoad?.(context);
  const page = await context.newPage();
  const problems = [];
  const seen = { sockets: 0, linkFetches: 0, closedByPage: false };
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  await page.route(`${PAGE}*`, async (route) => route.fulfill(await render(route.request().url(), cookie, looking, country, everyMusicAppASearch, song)));
  await page.route(LINKS, async (route) => {
    seen.linkFetches++;
    await route.fulfill({ status: 200, contentType: "application/json", body: wire.links(links) });
  });
  if (socket !== null) {
    await page.routeWebSocket(LIVE, (ws) => {
      seen.sockets++;
      ws.onClose(() => {
        seen.closedByPage = true;
      });
      socket?.(ws, seen);
    });
  }
  await page.goto(PAGE);
  return { page, context, problems, seen };
}

const TIDAL = TIDAL_LINK.url;
const order = (page) => page.$$eval("a.music-app", (all) => all.map((a) => a.dataset.musicApp).join(" "));
const buttonStyles = (page) => page.$$eval("a.music-app", (all) => new Set(all.map((a) => { const s = getComputedStyle(a); return [s.borderTopStyle, s.borderTopWidth, s.borderTopColor, s.color, s.opacity, s.fontWeight, a.getBoundingClientRect().height].join("|"); })).size);
const boxes = (page) => page.$$eval("a.music-app", (all) => all.map((a) => { const r = a.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(","); }));
const appleState = (page) =>
  page.$eval('a.music-app[data-music-app="apple"]', (a) => ({
    search: a.classList.contains("is-search"),
    href: a.href,
    go: Number(getComputedStyle(a.querySelector(".go")).opacity),
    find: Number(getComputedStyle(a.querySelector(".find")).opacity),
  }));
const appleTurnsReal = (page, timeout) => page.waitForFunction(() => !document.querySelector('a.music-app[data-music-app="apple"]').classList.contains("is-search"), null, { timeout });
/** Records every change to the page outside Apple's button, from now on. */
const watchOutsideApple = (page) =>
  page.evaluate(() => {
    window.changedOutsideApple = [];
    new MutationObserver((records) => {
      for (const record of records) {
        const element = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
        if (!element?.closest('a.music-app[data-music-app="apple"]')) window.changedOutsideApple.push(`${record.type} on ${element?.tagName}.${element?.className}`);
      }
    }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  });

{
  const { page, context, problems, seen } = await open({
    socket: (ws) => {
      ws.send(wire.snapshot());
      setTimeout(() => ws.send(APPLE_FOUND), 1000);
      setTimeout(() => ws.send(wire.done()), 1600);
    },
  });
  await watchOutsideApple(page);
  const before = await boxes(page);
  const start = await appleState(page);
  check("a search link shows the magnifier, not the arrow", start.search && start.find === 1 && start.go === 0, JSON.stringify(start));
  check('a search link is named "Apple Music search"', (await page.getByRole("link", { name: "Apple Music search", exact: true }).count()) === 1);
  check('a real link is named "Open in Deezer"', (await page.getByRole("link", { name: "Open in Deezer", exact: true }).count()) === 1);

  await appleTurnsReal(page, 5000);
  await wait(120);
  const mid = await appleState(page);
  check("the magnifier cross-fades into the arrow", mid.go > 0 && mid.go < 1 && mid.find > 0 && mid.find < 1, JSON.stringify(mid));
  await wait(500);
  const end = await appleState(page);
  check("the button turns real in place, with its href", !end.search && end.href === APPLE && end.go === 1 && end.find === 0, JSON.stringify(end));
  check('the found link is named "Open in Apple Music"', (await page.getByRole("link", { name: "Open in Apple Music", exact: true }).count()) === 1);
  check("no button moves or resizes", JSON.stringify(before) === JSON.stringify(await boxes(page)));
  const changed = await page.evaluate(() => window.changedOutsideApple);
  check("nothing outside Apple's button changes: no text, no sign of the look", changed.length === 0, changed.join("; "));
  await wait(500);
  check("on done the page closes its socket", seen.closedByPage, JSON.stringify(seen));
  check("one socket, no fetch, no errors", seen.sockets === 1 && seen.linkFetches === 0 && problems.length === 0, JSON.stringify({ ...seen, problems }));
  await context.close();
}

{
  const { page, context, problems } = await open({ country: "DE", socket: (ws) => setTimeout(() => ws.send(wire.found([TIDAL_LINK])), 500) });
  const before = await order(page);
  const tidal = page.locator('a.music-app[data-music-app="tidal"]');
  check("from Germany five music apps show and the rest are behind a closed \"More apps\"", before === "spotify youtube amazon apple deezer tidal soundcloud qobuz audiomack bandcamp qqmusic" && (await page.locator("a.music-app:visible").count()) === 5 && !(await tidal.isVisible()), before);
  check('"More apps" says how many it holds', (await page.locator("details.more summary").innerText()).replace(/\s+/g, " ").trim() === "More apps 6");
  await page.waitForFunction(() => !document.querySelector('a.music-app[data-music-app="tidal"]').classList.contains("is-search"), null, { timeout: 5000 }).catch(() => {});
  check("a real link swaps into a button behind the closed \"More apps\", and nothing is reordered", (await tidal.getAttribute("href")) === TIDAL && !(await tidal.isVisible()) && (await order(page)) === before && problems.length === 0, `${await tidal.getAttribute("href")} ${await order(page)} ${problems.join("; ")}`);
  await page.locator("details.more summary").click();
  check("opened, it shows the found link as a real one", (await tidal.isVisible()) && (await page.getByRole("link", { name: "Open in Tidal", exact: true }).count()) === 1);
  check("the swapped row still shows TIDAL's diamond and the name \"Tidal\"", (await tidal.locator("svg.ic").isVisible()) && (await tidal.locator(".name").textContent()) === "Open in Tidal");
  await context.close();
}

for (const [colorScheme, ink] of [["light", "rgb(0, 0, 0)"], ["dark", "rgb(255, 255, 255)"]]) {
  const { page, context } = await open({ country: "DE", looking: false, colorScheme });
  await page.locator("details.more summary").click();
  const tidal = page.locator('a.music-app[data-music-app="tidal"]');
  const row = await tidal.evaluate((a) => {
    const font = (name) => { const style = getComputedStyle(name); return [style.fontFamily, style.fontSize, style.fontWeight, style.color].join(" "); };
    const spotify = document.querySelector('a.music-app[data-music-app="spotify"]');
    return { fill: getComputedStyle(a.querySelector("svg.ic path")).fill, font: font(a.querySelector(".name")), spotifyFont: font(spotify.querySelector(".name")), height: a.getBoundingClientRect().height, spotify: spotify.getBoundingClientRect().height };
  });
  check(`${colorScheme}: TIDAL's diamond is ${ink}, its name in the same font as Spotify's, on a row as tall as the others`, row.fill === ink && row.font === row.spotifyFont && row.height === row.spotify, JSON.stringify(row));
  check(`${colorScheme}: a Tidal search link is named "Tidal search"`, (await page.getByRole("link", { name: "Tidal search", exact: true }).count()) === 1);
  const stack = await page.$$eval("details.more .stack > span", (all) => all.map((span) => span.className).join(" "));
  check(`${colorScheme}: "More apps" shows no TIDAL mark`, stack === "music-app-soundcloud music-app-qobuz music-app-audiomack music-app-bandcamp", stack);
  await context.close();
}

{
  const { page, context } = await open({ country: "DE", script: false, looking: false });
  const hidden = page.locator('a.music-app[data-music-app="soundcloud"]');
  const closed = !(await hidden.isVisible());
  await page.locator("details.more summary").click();
  check('"More apps" opens with the page\'s script blocked', closed && (await hidden.isVisible()) && (await page.locator("a.music-app:visible").count()) === 11);
  check("every button has the same border, colour, weight and height, behind \"More apps\" too", (await buttonStyles(page)) === 1);
  await page.locator("details.more summary").press("Enter");
  check("and closes again from the keyboard", !(await hidden.isVisible()));
  await context.close();
}

{
  const { page, context } = await open({ country: "DE", cookie: "saved-music-app=tidal", looking: false });
  const first = page.locator("a.music-app").first();
  const tag = first.locator(".tag");
  const gap = await first.evaluate((a) => a.querySelector(".tag").getBoundingClientRect().left - a.querySelector(".name").getBoundingClientRect().right);
  check('the Saved music app is first, with "Saved" right after its name', (await first.getAttribute("data-music-app")) === "tidal" && (await tag.innerText()) === "Saved" && gap >= 0 && gap <= 12, `gap ${gap}`);
  await context.close();
}

{
  const { page, context } = await open({ reducedMotion: "reduce", socket: (ws) => setTimeout(() => ws.send(APPLE_FOUND), 500) });
  await appleTurnsReal(page, 5000);
  const state = await appleState(page);
  const duration = await page.$eval('a.music-app[data-music-app="apple"] .go', (svg) => getComputedStyle(svg).transitionDuration);
  check("with reduced motion it changes without the fade", state.go === 1 && state.find === 0 && /^0s/.test(duration), `${JSON.stringify(state)} transition ${duration}`);
  await context.close();
}

{
  const { page, context } = await open({ socket: (ws) => ws.send(wire.snapshot([APPLE_LINK])) });
  const turned = await appleTurnsReal(page, 5000).then(() => true, () => false);
  check("a link already in the snapshot turns its button real", turned && (await appleState(page)).href === APPLE);
  await context.close();
}

{
  const { page, context, seen } = await open({
    beforeLoad: installClock,
    socket: (ws) => ws.send(wire.snapshot()),
  });
  await page.clock.runFor(34_000);
  await wait(200);
  const before = seen.closedByPage;
  await page.clock.runFor(2_000);
  await wait(200);
  check("the page stops listening about 35 s after it loaded", !before && seen.closedByPage, JSON.stringify({ closedAt34s: before, closedAt36s: seen.closedByPage }));
  await context.close();
}

{
  const { page, context } = await open({ cookie: "saved-music-app=apple", socket: (ws) => setTimeout(() => ws.send(APPLE_FOUND), 2000) });
  await page.waitForURL(APPLE, { timeout: 8000 }).catch(() => {});
  check("Auto-open opens the Saved music app's link that arrives within 10 s", page.url() === APPLE, `now at ${page.url()}`);
  await context.close();
}

{
  const { page, context } = await open({ cookie: "saved-music-app=apple", socket: (ws) => setTimeout(() => ws.send(APPLE_FOUND), 10500) });
  // A wrong Auto-open navigates away mid-wait; the URL check below names that failure.
  const turned = await appleTurnsReal(page, 15000).then(() => true, () => false);
  await wait(800);
  check("a Saved music app's link after 10 s turns its button real and opens nothing", turned && page.url() === PAGE, `now at ${page.url()}`);
  await context.close();
}

{
  const { page, context, seen } = await open({
    socket: (ws) => {
      ws.send(wire.snapshot());
      setTimeout(() => ws.close({ code: 1001 }), 300);
    },
    links: [APPLE_LINK],
  });
  await wait(800);
  const comeBack = () =>
    page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
  await comeBack();
  await appleTurnsReal(page, 5000).catch(() => {});
  await comeBack();
  await wait(500);
  const state = await appleState(page);
  check("coming back catches up with one fetch and doesn't reopen the socket", !state.search && seen.linkFetches === 1 && seen.sockets === 1, JSON.stringify({ ...seen, search: state.search }));
  await context.close();
}

for (const [name, socket] of [
  ["a socket that drops", (ws) => ws.close({ code: 1001 })],
  ["a socket that can't open", null],
]) {
  const { page, context, problems } = await open({ socket });
  await watchOutsideApple(page);
  await wait(800);
  const state = await appleState(page);
  const changed = await page.evaluate(() => window.changedOutsideApple);
  // Chromium logs the failed handshake itself; anything else is the page's.
  const pageErrors = problems.filter((text) => !text.startsWith(`WebSocket connection to '${LIVE}' failed`));
  check(`${name} leaves the page as it is, with no error`, state.search && changed.length === 0 && pageErrors.length === 0, JSON.stringify({ search: state.search, changed, problems }));
  await context.close();
}

{
  const { page, context, problems } = await open({ everyMusicAppASearch: true, socket: (ws) => ws.send(wire.found(EVERY_MUSIC_APP_FOUND)) });
  await wait(800);
  const hrefs = await page.$$eval("a.music-app", (all) => Object.fromEntries(all.map((a) => [a.getAttribute("data-music-app"), a.classList.contains("is-search") ? "still a search link" : a.href])));
  const missed = EVERY_MUSIC_APP_FOUND.filter((link) => hrefs[link.musicApp] !== link.url).map((link) => `${link.musicApp}: ${hrefs[link.musicApp]}`);
  check("a found link swaps in for every Catalog music app with a link host", EVERY_MUSIC_APP_FOUND.length > 0 && missed.length === 0 && problems.length === 0, [...missed, ...problems].join("; "));
  await context.close();
}

{
  // No Catalog music app has such an id yet, so these buttons are copies of Apple's under another id.
  const found = [
    { musicApp: "qq-music", url: "https://y.qq.com/n/ryqq/songDetail/0039MnYb0qxYhV" },
    { musicApp: "music163", url: "https://music.163.com/song?id=5221167" },
  ];
  const refused = { musicApp: 'apple"]', url: "https://evil.example/" };
  let connected;
  const socket = new Promise((resolve) => (connected = resolve));
  const { page, context, problems } = await open({ socket: connected });
  const ws = await Promise.race([socket, wait(5000)]);
  check("the page opens its socket", ws !== undefined);
  await page.evaluate((ids) => {
    const apple = document.querySelector('a.music-app[data-music-app="apple"]');
    for (const id of ids) {
      const copy = apple.cloneNode(true);
      copy.setAttribute("data-music-app", id);
      apple.after(copy);
    }
  }, found.map((link) => link.musicApp));
  ws?.send(wire.found([refused, ...found]));
  await wait(800);
  const hrefs = await page.$$eval("a.music-app:not(.is-search)", (all) => Object.fromEntries(all.map((a) => [a.getAttribute("data-music-app"), a.href])));
  for (const link of found) check(`a found link swaps in for the music app id ${link.musicApp}`, hrefs[link.musicApp] === link.url, hrefs[link.musicApp] ?? "still a search link");
  const taken = await page.$$eval("a.music-app", (all, url) => all.filter((a) => a.href === url).length, refused.url);
  check("a link under an id the check refuses changes nothing, with no error", (await appleState(page)).search && taken === 0 && problems.length === 0, problems.join("; "));
  await context.close();
}

{
  const { page, context, seen } = await open({ looking: false });
  await wait(800);
  check("with no look running the page opens no socket", seen.sockets === 0 && !(await page.evaluate(() => document.body.hasAttribute("data-live"))));
  await context.close();
}

// Chromium on Linux has no share sheet, so one is put in where a check needs it.
const ALBUM = "Whenever You Need Somebody";
const HEADLINE = "Never Gonna Give You Up – Rick Astley";
const SHARE = ".pass-on [data-share]";
const PHONE_AND_DESKTOP = [{ width: 390, height: 844 }, { width: 1280, height: 800 }];
const shareSheet = (context) => context.addInitScript(() => { Navigator.prototype.share = function (data) { window.shared = data; return Promise.reject(new DOMException("closed", "AbortError")); }; });
const noShareSheet = (context) => context.addInitScript(() => { delete Navigator.prototype.share; });
const clockAndShareSheet = async (context) => { await installClock(context); await shareSheet(context); };
const firstMusicAppTop = (page) => page.$eval("a.music-app", (a) => Math.round(a.getBoundingClientRect().top));
// The song's lines are measured as drawn, each line of text, not as their elements' boxes, which
// span the whole column and so never overlap the buttons.
const songLayout = (page) =>
  page.evaluate(({ copySelector, shareSelector }) => {
    const box = (r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height });
    const lines = (selector) => {
      const element = document.querySelector(`.meta ${selector}`);
      if (!element) return [];
      const range = document.createRange();
      range.selectNodeContents(element);
      return [...range.getClientRects()].map(box);
    };
    const shownBox = (selector) => {
      const found = document.querySelector(selector);
      return found && found.getClientRects().length > 0 ? box(found.getBoundingClientRect()) : null;
    };
    return {
      title: lines(".title"),
      artist: lines(".artist"),
      album: lines(".album"),
      textLeft: [...document.querySelectorAll(".meta .title, .meta .artist, .meta .album")].map((e) => Math.round(e.getBoundingClientRect().left)),
      titleWide: document.querySelector(".meta .title").getBoundingClientRect().width === document.querySelector(".meta").clientWidth,
      copy: shownBox(copySelector),
      share: shownBox(shareSelector),
      sideways: document.documentElement.scrollWidth > innerWidth,
    };
  }, { copySelector: COPY_LINK, shareSelector: SHARE });
const textBottom = (layout) => Math.max(...[...layout.title, ...layout.artist, ...layout.album].map((line) => line.bottom));
const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
function layoutFaults(layout) {
  const faults = [];
  const text = [...layout.title, ...layout.artist, ...layout.album];
  const besideLines = [...layout.artist, ...layout.album];
  if (layout.copy && besideLines.length > 0) {
    const linesMiddle = (Math.min(...besideLines.map((l) => l.top)) + Math.max(...besideLines.map((l) => l.bottom))) / 2;
    const buttonsMiddle = (layout.copy.top + layout.copy.bottom) / 2;
    if (Math.abs(buttonsMiddle - linesMiddle) > 3) faults.push(`the buttons' middle is at ${buttonsMiddle}, the lines' at ${linesMiddle}`);
  }
  for (const [name, button] of [["Copy", layout.copy], ["Share", layout.share]]) {
    if (!button) continue;
    if (Math.round(button.width) !== 48 || Math.round(button.height) !== 48) faults.push(`${name} is ${button.width}×${button.height}`);
    if (text.some((line) => overlaps(line, button))) faults.push(`${name} overlaps the text`);
  }
  if (layout.copy && layout.share && layout.copy.right > layout.share.left) faults.push("Share is not right of Copy");
  if (layout.sideways) faults.push("the page scrolls sideways");
  if (new Set(layout.textLeft).size !== 1) faults.push(`the lines start at ${layout.textLeft}`);
  return faults;
}

for (const viewport of PHONE_AND_DESKTOP) {
  const song = { album: ALBUM };
  const { page, context, problems } = await open({ looking: false, song, viewport, beforeLoad: shareSheet });
  const layout = await songLayout(page);
  const beside = layout.copy !== null && layout.share !== null && [...layout.artist, ...layout.album].every((line) => line.right <= layout.copy.left) && layout.share.top === layout.copy.top;
  const withScript = await firstMusicAppTop(page);
  const otherButtons = await page.$$eval("main button:not(.round)", (all) => all.length);
  await context.close();
  const noScript = await open({ looking: false, song, viewport, script: false });
  const withoutScript = await firstMusicAppTop(noScript.page);
  const bareLayout = await songLayout(noScript.page);
  await noScript.context.close();
  const faults = layoutFaults(layout);
  // How far a line wraps beside the buttons depends on the font: with the CI runner's DejaVu Sans the
  // album takes two lines at 390 px, with a narrower font one. Only the buttons' own height may not push the music apps.
  const linesGrew = textBottom(layout) - textBottom(bareLayout);
  const musicAppsMoved = withScript - withoutScript;
  check(`at ${viewport.width} px Copy then Share sit beside the artist and the album, centred on them, left-aligned lines, the first music app moves down no further than the song's lines grew by wrapping beside them, and no other button is on the page`, beside && layout.titleWide && faults.length === 0 && Math.abs(musicAppsMoved - linesGrew) <= 1 && otherButtons === 0 && problems.length === 0, JSON.stringify({ faults, musicAppsMoved, linesGrew, withScript, withoutScript, otherButtons, problems, layout }));
}

{
  const { page, context, problems } = await open({ looking: false, permissions: CLIPBOARD_ALLOWED, beforeLoad: clockAndShareSheet });
  await stopClock(page);
  const named = { copy: await page.getByRole("button", { name: "Copy link", exact: true }).count(), share: await page.getByRole("button", { name: "Share", exact: true }).count() };
  await page.click(COPY_LINK);
  await settled(() => copyLinkSays(page), "Copied");
  const status = await page.getByRole("status").filter({ hasText: "Copied" }).count();
  const bubble = await page.$eval("#copy-said", (said, copySelector) => {
    const at = said.getBoundingClientRect();
    const copy = document.querySelector(copySelector).getBoundingClientRect();
    return { above: at.bottom <= copy.top, gap: Math.round(copy.top - at.bottom), rightEdge: Math.round(copy.right - at.right), inView: at.left >= 0 && at.right <= innerWidth && at.top >= 0 };
  }, COPY_LINK);
  check('Copy and Share are buttons named "Copy link" and "Share", and "Copied" shows in a bubble just above Copy, in a status region', named.copy === 1 && named.share === 1 && status === 1 && bubble.above && bubble.gap <= 12 && bubble.rightEdge === 0 && bubble.inView && problems.length === 0, JSON.stringify({ named, status, bubble, problems }));
  await context.close();
}

{
  const { page, context, problems } = await open({ looking: false, beforeLoad: shareSheet });
  const shown = await page.locator(SHARE).isVisible();
  await page.click(SHARE);
  await settled(() => page.evaluate(() => window.shared !== undefined), true);
  const shared = await page.evaluate(() => window.shared);
  await wait(100);
  check("where the browser can share, Share shows and hands the share sheet the song's headline and the short link, and a closed share sheet is no error", shown && JSON.stringify(shared) === JSON.stringify({ title: HEADLINE, url: PAGE }) && problems.length === 0, JSON.stringify({ shown, shared, problems }));
  await context.close();
}

{
  const { page, context } = await open({ looking: false, beforeLoad: noShareSheet });
  check("where the browser can't share, Copy shows and Share stays hidden", (await page.locator(COPY_LINK).isVisible()) && (await page.locator(SHARE).count()) === 1 && !(await page.locator(SHARE).isVisible()));
  await context.close();
}

{
  const { page, context } = await open({ looking: false, script: false });
  check("with the page's script blocked neither Copy nor Share shows", (await page.locator(".pass-on button").count()) === 2 && (await page.locator(".pass-on button:visible").count()) === 0);
  await context.close();
}

{
  const { page, context } = await open({ looking: false, beforeLoad: shareSheet });
  const walk = [];
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => {
      const element = document.activeElement;
      const style = getComputedStyle(element);
      return { name: element.getAttribute("aria-label"), outline: `${style.outlineStyle} ${style.outlineWidth}` };
    });
    walk.push(focus);
    if (focus.name === "Share") break;
  }
  const names = walk.map((step) => step.name).filter(Boolean);
  check("Tab reaches Copy, then Share, and each shows a focus ring", JSON.stringify(names) === '["Copy link","Share"]' && walk.filter((step) => step.name).every((step) => step.outline === "solid 2px"), JSON.stringify(walk));
  await context.close();
}

for (const [name, song] of [
  ["a long title, artist and album", { title: "Never Gonna Give You Up (Extended Disco Remix by Somebody With A Very Long Name)", artist: "Rick Astley, The Very Long Orchestra Of Somewhere, and Friends", album: "Whenever You Need Somebody (Deluxe Remastered Anniversary Edition, 2022)" }],
  ["an unbroken word for an artist", { artist: "Rickastleyrickastleyrickastleyrickastley", album: ALBUM }],
  ["no album", { album: null }],
  ["an album and no artist", { artist: "", album: ALBUM }],
  ["neither artist nor album", { artist: "", album: null }],
]) {
  for (const viewport of PHONE_AND_DESKTOP) {
    const { page, context } = await open({ looking: false, song, viewport, beforeLoad: shareSheet });
    const layout = await songLayout(page);
    const faults = layoutFaults(layout);
    const shown = layout.copy !== null && layout.share !== null;
    const metaHolds = await page.$eval(".meta", (meta) => {
      const box = meta.getBoundingClientRect();
      return [...meta.querySelectorAll(".pass-on button")].every((b) => { const r = b.getBoundingClientRect(); return r.bottom <= box.bottom && r.top >= box.top; });
    });
    check(`at ${viewport.width} px a song with ${name} lays out with no overlap, the buttons centred on the artist and album, and nothing sideways`, shown && metaHolds && faults.length === 0, JSON.stringify({ faults, metaHolds, layout }));
    await context.close();
  }
}

for (const [colorScheme, ink, paper] of [["light", "rgb(0, 0, 0)", "rgb(255, 255, 255)"], ["dark", "rgb(255, 255, 255)", "rgb(0, 0, 0)"]]) {
  const { page, context } = await open({ looking: false, colorScheme, permissions: CLIPBOARD_ALLOWED, beforeLoad: clockAndShareSheet });
  await stopClock(page);
  const style = (selector) => page.$eval(selector, (element) => { const s = getComputedStyle(element); return { color: s.color, background: s.backgroundColor, border: s.borderTopStyle, borderColor: s.borderTopColor }; });
  // Read before the click, which leaves the pointer over Copy.
  const look = { copy: await style(COPY_LINK), share: await style(SHARE) };
  await page.click(COPY_LINK);
  await settled(() => copyLinkSays(page), "Copied");
  look.said = await style("#copy-said");
  const TRANSPARENT = "rgba(0, 0, 0, 0)";
  const outlined = (button) => button.color === ink && button.background === TRANSPARENT && button.border === "solid" && button.borderColor !== TRANSPARENT;
  check(`${colorScheme}: both buttons are outlined with their icon in the page's ink, and "Copied" is paper on ink`, outlined(look.copy) && outlined(look.share) && look.said.color === paper && look.said.background === ink, JSON.stringify(look));
  await context.close();
}

{
  const { page, context, problems } = await open({ looking: false, permissions: CLIPBOARD_ALLOWED, beforeLoad: installClock });
  await stopClock(page);
  await page.click(COPY_LINK);
  const said = await settled(() => copyLinkSays(page), "Copied");
  const copied = await clipboard(page);
  await page.clock.runFor(1500);
  const stillSaid = await copyLinkSays(page);
  await page.clock.runFor(200);
  check('"Copy link" copies the short link and says "Copied" for 1.6 s', said === "Copied" && copied === PAGE && stillSaid === "Copied" && (await copyLinkSays(page)) === "" && problems.length === 0, JSON.stringify({ said, copied, stillSaid, after: await copyLinkSays(page), problems }));

  await page.click(COPY_LINK);
  await settled(() => copyLinkSays(page), "Copied");
  await page.clock.runFor(1000);
  // "Copied" already shows, so the clipboard is what tells that the second copy, and its flash, are done.
  await page.evaluate(() => navigator.clipboard.writeText("something else"));
  await page.click(COPY_LINK);
  await settled(() => clipboard(page), PAGE);
  await page.clock.runFor(1000);
  const restarted = await copyLinkSays(page);
  await page.clock.runFor(700);
  check('a second copy while "Copied" shows starts the 1.6 s again, and the bubble still goes', restarted === "Copied" && (await copyLinkSays(page)) === "", JSON.stringify({ restarted, after: await copyLinkSays(page) }));
  await context.close();
}

{
  const { page, context } = await open({ looking: false, permissions: CLIPBOARD_ALLOWED, beforeLoad: installClock });
  await stopClock(page);
  const before = { says: await coverSays(page), out: await recordIsOut(page) };
  await page.click(".cover");
  const said = await settled(() => coverSays(page), "Copied");
  const during = { copied: await clipboard(page), out: await recordIsOut(page) };
  await page.clock.runFor(1700);
  const after = await coverSays(page);
  await page.click(".cover");
  check('a click on the cover copies the short link, says "Copied" on the cover for 1.6 s, and slides the record out; a second click slides it back', before.says === "" && !before.out && said === "Copied" && during.copied === PAGE && during.out && after === "" && !(await recordIsOut(page)), JSON.stringify({ before, said, during, after, outAgain: await recordIsOut(page) }));
  await context.close();
}

{
  const refuseCopies = (context) => context.addInitScript(() => { Clipboard.prototype.writeText = () => Promise.reject(new Error("refused")); });
  const { page, context, problems } = await open({ looking: false, beforeLoad: async (context) => { await installClock(context); await refuseCopies(context); } });
  await stopClock(page);
  await page.click(".cover");
  const cover = await settled(() => coverSays(page), "Couldn't copy");
  await page.click(COPY_LINK);
  const button = await settled(() => copyLinkSays(page), "Couldn't copy");
  await page.clock.runFor(1700);
  check('a copy the browser refuses says "Couldn\'t copy" on the cover and at the Copy button, then both go, with no error', cover === "Couldn't copy" && button === "Couldn't copy" && (await coverSays(page)) === "" && (await copyLinkSays(page)) === "" && problems.length === 0, JSON.stringify({ cover, button, coverAfter: await coverSays(page), buttonAfter: await copyLinkSays(page), problems }));
  await context.close();
}

{
  // An old browser, or a page not served over https, has no navigator.clipboard.
  const noClipboardApi = (context) => context.addInitScript(() => { window.realClipboard = navigator.clipboard; Object.defineProperty(Navigator.prototype, "clipboard", { get: () => undefined }); });
  const { page, context, problems } = await open({ looking: false, permissions: CLIPBOARD_ALLOWED, beforeLoad: async (context) => { await installClock(context); await noClipboardApi(context); } });
  await stopClock(page);
  await page.evaluate(() => window.realClipboard.writeText("something else"));
  await page.click(COPY_LINK);
  const said = await settled(() => copyLinkSays(page), "Copied");
  const state = await page.evaluate(async () => ({ copied: await window.realClipboard.readText(), textareas: document.querySelectorAll("textarea").length }));
  check("without the clipboard API the copy still works, and leaves nothing behind in the page", said === "Copied" && state.copied === PAGE && state.textareas === 0 && problems.length === 0, JSON.stringify({ said, ...state, problems }));
  await context.close();
}

{
  const { page, context, problems } = await open({ looking: false, permissions: CLIPBOARD_ALLOWED, beforeLoad: installClock });
  await stopClock(page);
  const rpm = () => turning(page, ".cover .platter");
  const lean = () => page.$eval(".cover", (cover) => ["--lean-x", "--lean-y"].map((name) => cover.style.getPropertyValue(name)));
  const dust = await page.$eval(".cover .platter", (platter) => ({ live: platter.classList.contains("live"), width: platter.querySelector("canvas.dust")?.width ?? 0 }));
  const idle = await rpm();
  check("the script takes the record over: one turning at 2 rpm, with its dust drawn", dust.live && dust.width > 0 && JSON.stringify(idle) === "[2]", JSON.stringify({ dust, idle }));

  // Chromium folds the pointer moves made within one frame into one, so each move waits until the page has seen it.
  await page.evaluate(() => document.addEventListener("pointermove", (event) => { window.pointerAt = `${event.clientX},${event.clientY}`; }, true));
  const moveTo = async ([x, y]) => {
    await page.mouse.move(x, y);
    await settled(() => page.evaluate(() => window.pointerAt), `${x},${y}`);
  };
  // Four spots round the platter's middle as it shows now. The disc slides by CSS, in real time, so
  // the spots are read once it stands still.
  const spots = () =>
    page.$eval(".cover .platter", async (platter) => {
      await Promise.all(platter.parentElement.getAnimations().map((slide) => slide.finished.catch(() => {})));
      const box = platter.getBoundingClientRect();
      const x = Math.round(box.left + box.width / 2), y = Math.round(box.top + box.height / 2), reach = Math.round(platter.offsetWidth * 0.3);
      return { right: [x + reach, y], below: [x, y + reach], left: [x - reach, y], above: [x, y - reach] };
    });
  // The lean follows the pointer and moves where the middle shows, so the pointer comes to rest on a
  // spot in two goes. After that the same spot is no move at all, and a sweep starts from a known angle.
  const restOn = async (spot) => {
    for (let go = 0; go < 2; go++) {
      await moveTo((await spots())[spot]);
      await page.clock.runFor(RECORD_SETTLES);
    }
    return spots();
  };

  const corner = await page.$eval(".cover", (cover) => { const box = cover.getBoundingClientRect(); return [Math.round(box.left + 8), Math.round(box.top + 8)]; });
  await moveTo(corner);
  await page.clock.runFor(RECORD_SETTLES);
  const hovered = { rpm: await rpm(), lean: (await lean()).map(parseFloat) };
  check("under the pointer the record turns at 5 rpm, and with the pointer in a corner it leans nearly its 6°", JSON.stringify(hovered.rpm) === "[5]" && hovered.lean[0] > 5 && hovered.lean[0] <= 6 && hovered.lean[1] < -5 && hovered.lean[1] >= -6, JSON.stringify(hovered));

  // Screen angles grow clockwise, the way the record turns. A quarter turn along the spin is worth
  // 3 rpm, and four the other way take off 12; each is read one frame later, a little faded.
  let at = await restOn("right");
  await moveTo(at.right);
  await moveTo(at.below);
  await page.clock.runFor(20);
  const along = (await rpm())[0];
  at = await restOn("below");
  const calm = (await rpm())[0];
  for (const spot of [at.below, at.right, at.above, at.left, at.below]) await moveTo(spot);
  await page.clock.runFor(20);
  const against = (await rpm())[0];
  check("a quarter turn of the pointer along the spin speeds the record up by 3 rpm, the nudge fades, and a full turn against it turns the record backwards", along > 7.3 && along < 8.7 && calm === 5 && against > -8 && against < -5.5, JSON.stringify({ along, calm, against }));
  await page.clock.runFor(RECORD_SETTLES);

  await page.mouse.click(...corner);
  await settled(() => recordIsOut(page), true);
  await page.clock.runFor(RECORD_SETTLES);
  const playing = await rpm();
  await page.mouse.click(...corner);
  await settled(() => recordIsOut(page), false);
  await page.clock.runFor(RECORD_SETTLES);
  const stopped = await rpm();
  await moveTo([380, 830]);
  await page.clock.runFor(RECORD_SETTLES);
  const gone = { rpm: await rpm(), lean: await lean() };
  check("a click plays the record at 16 rpm, a second click ends that, and with the pointer gone it is back at 2 rpm and straight", JSON.stringify(playing) === "[16]" && JSON.stringify(stopped) === "[5]" && JSON.stringify(gone) === '{"rpm":[2],"lean":["",""]}' && problems.length === 0, JSON.stringify({ playing, stopped, gone, problems }));
  await context.close();
}

{
  const { page, context, problems } = await open({ looking: false, reducedMotion: "reduce" });
  const state = () => page.$eval(".cover", (cover) => ({ live: cover.querySelector(".platter").classList.contains("live"), dust: cover.querySelectorAll("canvas").length, turnings: cover.querySelector(".platter").getAnimations().length, out: cover.classList.contains("spinning") }));
  const before = await state();
  await page.click(".cover");
  const after = await state();
  check("with reduced motion the script leaves the record alone, and a click still slides it out", !before.live && before.dust === 0 && before.turnings === 0 && !before.out && after.out && after.turnings === 0 && problems.length === 0, JSON.stringify({ before, after, problems }));
  await context.close();
}

{
  const { page, context, problems } = await open({ looking: false });
  const offer = page.locator(".save-offer");
  const shows = async () => ((await offer.isVisible()) ? { says: (await offer.locator("p").innerText()).trim(), yes: await offer.locator("[data-save-offer-yes]").evaluate((a) => a.href) } : null);
  const atLoad = await shows();
  await page.click('a.music-app[data-music-app="spotify"]');
  const spotify = await shows();
  await page.click('a.music-app[data-music-app="deezer"]');
  const deezer = await shows();
  await page.click("[data-save-offer-no]");
  const dismissed = await shows();
  const want = (name, id) => JSON.stringify({ says: `Go straight to ${name} next time? boppin links will skip this page.`, yes: `${PAGE}?music-app=${id}` });
  check("a click on a music app's button shows the offer to save that music app, hidden until then, with Yes as the link that saves it", atLoad === null && JSON.stringify(spotify) === want("Spotify", "spotify"), JSON.stringify({ atLoad, spotify }));
  check('a click on another music app\'s button moves the offer to that music app, and "Not now" hides it', JSON.stringify(deezer) === want("Deezer", "deezer") && dismissed === null && problems.length === 0, JSON.stringify({ deezer, dismissed, problems }));
  await context.close();
}

{
  // Tidal has only a search link here, so the page shows and is not Auto-opened.
  const { page, context } = await open({ looking: false, cookie: "saved-music-app=tidal" });
  await page.click('a.music-app[data-music-app="tidal"]');
  const onSaved = await page.locator(".save-offer").isVisible();
  await page.click('a.music-app[data-music-app="spotify"]');
  check("a click on the Saved music app's own button offers nothing, and one on another music app's offers to save that one", !onSaved && (await page.locator(".save-offer [data-save-offer-name]").innerText()) === "Spotify" && (await page.locator(".save-offer").isVisible()));
  await context.close();
}

{
  const { page, context } = await open({ looking: false, script: false });
  await page.click('a.music-app[data-music-app="spotify"]');
  check("with the page's script blocked the offer to save a music app never shows", !(await page.locator(".save-offer").isVisible()));
  await context.close();
}

const LANDING = "https://boppin.test/";
const REFUSED = "boppin doesn't know that site. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.";

/**
 * The landing page, counting the paste box's submits to /api/v1/paste and its suggestion calls to
 * /api/v1/suggestion-rows. `failed` opens it on a failed paste of those words. `suggest(words)` answers a
 * call: its rows and how long it takes (a link gets the paste mark). /api/v1/paste answers only once
 * `held` resolves, and `answer` says how: "bop" as the Worker answers a paste that makes the bop
 * (JSON to the script, the bop page to a form post), "refused" as it answers one it
 * refuses, "fail-fetch" by failing the script's post (a plain submit then gets the bop). `posts`
 * says which of the two sent each. `loads` lists each load of the landing page and the bop page.
 * The bop page is rendered with the Saved music app in `cookie`, and `socket(ws)` plays the Bop's
 * object for it. `beforeLoad(context)` runs before the page loads.
 */
async function openLanding({ script = true, failed = null, viewport = { width: 390, height: 844 }, suggest = () => ({ rows: SUGGESTED_ROWS, delay: 0 }), held = null, answer = "bop", cookie = null, socket = null, beforeLoad } = {}) {
  const context = await browser.newContext({ javaScriptEnabled: script, permissions: CLIPBOARD_ALLOWED, viewport });
  await noOutsideAddress(context);
  await beforeLoad?.(context);
  const page = await context.newPage();
  const submits = [];
  const posts = [];
  const suggests = [];
  const problems = [];
  const loads = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.route((url) => url.origin === new URL(LANDING).origin && url.pathname === "/", async (route) => {
    const url = route.request().url();
    loads.push(url);
    await route.fulfill(failed !== null ? await renderPasteFailed(url, failed) : await renderLanding(url));
  });
  await page.route(`${PAGE}*`, async (route) => {
    const url = route.request().url();
    loads.push(url);
    await route.fulfill(await render(url, cookie, true, null));
  });
  if (socket !== null) await page.routeWebSocket(LIVE, (ws) => socket(ws));
  await page.route(`${LANDING}api/v1/paste`, async (route) => {
    const url = new URLSearchParams(route.request().postData() ?? "").get("url");
    const by = route.request().resourceType() === "fetch" ? "script" : "form";
    submits.push(url);
    posts.push({ by, url });
    await held;
    if (answer === "fail-fetch" && by === "script") return route.abort();
    if (answer === "refused") return route.fulfill(await renderRefused(by === "script", route.request().url(), url, REFUSED));
    // Chromium fails a form's navigation that a route answers with a redirect, so a form post gets
    // the page the Worker's 303 leads to, at the post's address.
    await route.fulfill(by === "script" ? await renderPasted() : await render(ARRIVAL, cookie, true, null));
  });
  await page.route(`${LANDING}api/v1/suggestion-rows`, async (route) => {
    const words = new URLSearchParams(route.request().postData() ?? "").get("q");
    suggests.push(words);
    const { rows, delay } = suggest(words);
    if (delay > 0) await wait(delay);
    // The page may have aborted the call meanwhile.
    await route.fulfill(await renderSuggestions(words, rows)).catch(() => {});
  });
  await page.goto(LANDING);
  return { page, context, submits, posts, suggests, problems, loads };
}

/** Types like a person: a key at a time, quicker than the pause that sends a call. */
async function type(page, text) {
  await page.focus("#url");
  await page.keyboard.type(text, { delay: 60 });
}

/** Waits for rows to show; a check that needs them fails on its own if they never do. */
const rowsShow = (page) => page.waitForSelector(".suggest:not([hidden]) [role=option]", { timeout: 3000 }).catch(() => {});

/** Types, then waits for the suggestions to show; a check that needs them fails on its own if they never do. */
async function typeUntilSuggested(page, text) {
  await type(page, text);
  await page.waitForSelector(".suggest:not([hidden])", { timeout: 3000 }).catch(() => {});
}

const shownRows = (page) => page.$$eval(".suggest:not([hidden]) [role=option]", (all) => all.map((row) => ({ link: row.dataset.link, on: row.getAttribute("aria-selected") === "true" })));
const highlighted = async (page) => (await shownRows(page)).findIndex((row) => row.on);

const FINDING = "Finding songs";
const NO_SONG = "No song found. Try other words, or paste a link.";
const KEEP_TYPING = "Keep typing: a song search needs 3 letters.";
const EMPTY_BOX = "Paste a song link, or search for a song.";
const SPOTIFY_LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";

/** The note the panel shows, "" when none shows, and what a screen reader is told. */
const shownNote = (page) => page.evaluate(() => {
  const note = document.querySelector(".suggest:not([hidden]) .note:not([hidden])");
  return note ? note.textContent : "";
});
const toldNote = (page) => page.evaluate(() => document.querySelector("form.convert .suggest-status[role=status]")?.textContent ?? null);

/** A real paste: the text goes through the clipboard and Ctrl+V into the focused paste box. */
async function paste(page, text) {
  await page.evaluate((value) => navigator.clipboard.writeText(value), text);
  await page.focus("#url");
  await page.keyboard.press("ControlOrMeta+V");
  await wait(500);
}

for (const link of [
  "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  "Listen on Spotify: https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  "spotify:track:4uLU6hMCjMI75M1A2tKUQC",
  "GBARL0600786",
]) {
  const { page, context, submits } = await openLanding();
  await paste(page, link);
  const options = await page.locator(".suggest [role=option]").count();
  check(`pasting the link ${JSON.stringify(link)} submits it at once, with no row`, submits.length === 1 && submits[0] === link && options === 0, JSON.stringify({ submits, options }));
  await context.close();
}

// Words are never posted: with no Suggestions for them, Enter says so. A bare host and path on a
// host boppin doesn't know is words too (#142), and so is a "://" that is no http(s) link.
for (const words of ["Bohemian Rhapsody Queen", "will.i.am", "Mr.Brightside/Killers", "Nightcore://Remix"]) {
  const { page, context, submits, suggests } = await openLanding({ suggest: () => ({ rows: [], delay: 0 }) });
  await paste(page, words);
  const afterPaste = submits.length;
  await page.keyboard.press("Enter");
  const note = await settled(() => shownNote(page), NO_SONG);
  await wait(300);
  check(`pasting ${JSON.stringify(words)} waits for Enter, which posts nothing and says no song was found`, afterPaste === 0 && submits.length === 0 && JSON.stringify(suggests) === JSON.stringify([words]) && note === NO_SONG, JSON.stringify({ afterPaste, submits, suggests, note }));
  await context.close();
}

// A link that didn't come by paste, and a bare host and path the server calls a link, get one row
// of their own, picked like a Suggestion.
const linkRows = (page) => page.$$eval(".suggest:not([hidden]) [role=option]", (all) => all.map((row) => ({ says: row.querySelector(".song-title").textContent, text: row.querySelector(".song-artist").textContent, on: row.getAttribute("aria-selected") === "true" })));
const BARE_LINK = "deezer.com/track/908604612";
const ISRC = "USUG11904206";

for (const [typed, says] of [
  [BARE_LINK, "Bop this link"],
  [ISRC, "Bop this ISRC"],
  [SPOTIFY_LINK, "Bop this link"],
  ["isrc: usug1-19-04206", "Bop this ISRC"],
]) {
  for (const how of ["Enter", "a click"]) {
    const { page, context, submits, problems } = await openLanding();
    await type(page, typed);
    await rowsShow(page);
    const rows = await linkRows(page);
    if (how === "Enter") await page.keyboard.press("Enter");
    else await page.locator(".suggest [role=option]").first().click({ timeout: 3000 }).catch(() => {});
    await settled(() => submits.length, 1);
    check(`typing ${JSON.stringify(typed)} shows one "${says}" row holding the text, and ${how} on it makes the bop`, JSON.stringify(rows) === JSON.stringify([{ says, text: typed, on: true }]) && JSON.stringify(submits) === JSON.stringify([typed]) && problems.length === 0, JSON.stringify({ rows, submits, problems }));
    await context.close();
  }
}

{
  const { page, context, submits } = await openLanding({ suggest: () => ({ rows: [], delay: 0 }) });
  await paste(page, "deezer.com/track/3135556");
  await rowsShow(page);
  const afterPaste = { submits: submits.length, rows: await linkRows(page) };
  await page.keyboard.press("Enter");
  await settled(() => submits.length, 1);
  check("a pasted bare host and path, which only the server can tell is a link, gets the \"Bop this link\" row, and Enter posts it", JSON.stringify(afterPaste) === JSON.stringify({ submits: 0, rows: [{ says: "Bop this link", text: "deezer.com/track/3135556", on: true }] }) && JSON.stringify(submits) === '["deezer.com/track/3135556"]', JSON.stringify({ afterPaste, submits }));
  await context.close();
}

{
  // The page's clock stands still: Enter comes before the typing pause, so the server hasn't said yet.
  const { page, context, submits, suggests } = await openLanding({ suggest: () => ({ rows: [], delay: 300 }), beforeLoad: installClock });
  await stopClock(page);
  await page.fill("#url", "deezer.com/track/3135556");
  await page.keyboard.press("Enter");
  await settled(() => suggests.length, 1);
  const finding = await shownNote(page);
  await rowsShow(page);
  const rows = await linkRows(page);
  const before = submits.length;
  await page.keyboard.press("Enter");
  await settled(() => submits.length, 1);
  check("Enter on a typed bare host and path before the server says it is a link asks it, shows its row and bops nothing, and Enter again posts it", JSON.stringify(suggests) === '["deezer.com/track/3135556"]' && finding === FINDING && JSON.stringify(rows) === JSON.stringify([{ says: "Bop this link", text: "deezer.com/track/3135556", on: true }]) && before === 0 && JSON.stringify(submits) === '["deezer.com/track/3135556"]', JSON.stringify({ suggests, finding, rows, before, submits }));
  await context.close();
}

{
  const { page, context, submits } = await openLanding({ answer: "refused" });
  await paste(page, SPOTIFY_LINK);
  await page.waitForSelector("#error", { timeout: 5000 }).catch(() => {});
  await page.focus("#url");
  await page.keyboard.press("End");
  await page.keyboard.press("Backspace");
  const edited = SPOTIFY_LINK.slice(0, -1);
  const rows = await linkRows(page);
  check("a pasted link boppin refused, edited afterwards, gets the \"Bop this link\" row", JSON.stringify(rows) === JSON.stringify([{ says: "Bop this link", text: edited, on: true }]) && submits.length === 1, JSON.stringify({ rows, submits }));
  await context.close();
}

{
  const { page, context, submits } = await openLanding();
  await type(page, ISRC);
  await rowsShow(page);
  const box = page.getByRole("combobox", { name: "Song link" });
  const listbox = page.getByRole("listbox", { name: "Songs" });
  const named = await listbox.getByRole("option", { name: `Bop this ISRC ${ISRC}` }).count();
  const first = { expanded: await box.getAttribute("aria-expanded"), active: await box.getAttribute("aria-activedescendant") };
  await page.keyboard.press("Escape");
  const closed = await page.locator(".suggest").isHidden();
  await page.keyboard.press("ArrowDown");
  const reached = { shown: await page.locator(".suggest").isVisible(), rows: await linkRows(page), active: await box.getAttribute("aria-activedescendant") };
  const activeIsRow = await page.$eval(`#${reached.active}`, (row) => row.getAttribute("role") === "option").catch(() => false);
  await page.keyboard.press("Enter");
  await settled(() => submits.length, 1);
  check("the \"Bop this ISRC\" row is an option of the combobox, named by what it says and its text: the box points at it, Escape closes it, an arrow key reaches it again, and Enter picks it", named === 1 && first.expanded === "true" && first.active !== null && closed && reached.shown && reached.rows.length === 1 && reached.rows[0].on && activeIsRow && JSON.stringify(submits) === JSON.stringify([ISRC]), JSON.stringify({ named, first, closed, reached, activeIsRow, submits }));
  await context.close();
}

{
  const { page, context, submits } = await openLanding({ answer: "refused" });
  await type(page, BARE_LINK);
  await rowsShow(page);
  await page.keyboard.press("Enter");
  await page.waitForSelector("#error", { timeout: 5000 }).catch(() => {});
  const after = { error: await page.locator("#error").textContent().catch(() => null), text: await page.locator("#url").inputValue(), busy: await page.$eval("form.convert", (form) => form.classList.contains("busy")) };
  check("a typed link boppin refuses gets its message under the box, with the text still in it", JSON.stringify(after) === JSON.stringify({ error: REFUSED, text: BARE_LINK, busy: false }) && JSON.stringify(submits) === JSON.stringify([BARE_LINK]), JSON.stringify({ after, submits }));
  await context.close();
}

for (const typed of ["", "   "]) {
  const { page, context, submits, suggests } = await openLanding();
  await page.fill("#url", typed);
  await page.focus("#url");
  await page.keyboard.press("Enter");
  const note = await settled(() => shownNote(page), EMPTY_BOX);
  check(`Enter on ${typed === "" ? "an empty box" : "a box of spaces"} says what goes in it, and posts and asks nothing`, note === EMPTY_BOX && (await toldNote(page)) === EMPTY_BOX && submits.length === 0 && suggests.length === 0, JSON.stringify({ note, submits, suggests }));
  await context.close();
}

{
  const { page, context, submits } = await openLanding({ script: false });
  await page.fill("#url", "Bohemian Rhapsody Queen");
  await page.keyboard.press("Enter");
  await page.waitForLoadState();
  await wait(300);
  check("without the script Enter submits the paste box", submits.length === 1 && submits[0] === "Bohemian Rhapsody Queen", JSON.stringify(submits));
  await context.close();
}

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  const { page, context, problems } = await openLanding({ viewport });
  await page.fill("#url", "blinding lig");
  const buttons = await page.locator("form.convert button:visible").evaluateAll((all) => all.map((button) => button.getAttribute("aria-label") ?? button.textContent.trim()));
  check(`at ${viewport.width} px the paste box has no bop button with the script, only the clear button`, JSON.stringify(buttons) === '["Clear"]' && (await page.locator(BOP_BUTTON).count()) === 0 && problems.length === 0, JSON.stringify({ buttons, problems }));
  await context.close();
}

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  const { page, context, submits } = await openLanding({ script: false, viewport });
  const shown = await page.locator(BOP_BUTTON).isVisible();
  await page.fill("#url", SPOTIFY_LINK);
  await page.click(BOP_BUTTON);
  await page.waitForLoadState();
  await settled(() => submits.length, 1);
  check(`at ${viewport.width} px without the script the bop button shows and submits a link`, shown && JSON.stringify(submits) === JSON.stringify([SPOTIFY_LINK]), JSON.stringify({ shown, submits }));
  await context.close();
}

{
  const { page, context, submits, suggests, problems } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  const shown = await shownRows(page);
  check("typing words and pausing sends one suggestion call, for the words typed", JSON.stringify(suggests) === JSON.stringify(["blinding lig"]), JSON.stringify(suggests));
  check("the suggestions show with The Weeknd's song first and highlighted", shown.length === 5 && shown[0].link === SUGGESTED_ROWS[0].link && shown[0].on && shown.filter((row) => row.on).length === 1, JSON.stringify(shown));
  await page.keyboard.press("Enter");
  await wait(500);
  check("Enter makes the bop of the highlighted row", submits.length === 1 && submits[0] === SUGGESTED_ROWS[0].link && problems.length === 0, JSON.stringify({ submits, problems }));
  await context.close();
}

{
  // Held past the 200 ms the panel waits after the box loses focus.
  const { page, context, submits } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  const row = await page.locator(`.suggest [data-link="${SUGGESTED_ROWS[1].link}"]`).boundingBox();
  await page.mouse.move(row.x + row.width / 2, row.y + row.height / 2);
  await page.mouse.down();
  await wait(400);
  await page.mouse.up();
  await settled(() => submits.length, 1);
  check("a long press on a row still makes its bop", JSON.stringify(submits) === JSON.stringify([SUGGESTED_ROWS[1].link]), JSON.stringify(submits));
  await context.close();
}

{
  const held = new Promise(() => {});
  const { page, context, submits, suggests } = await openLanding({ held });
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  await settled(() => submits.length, 1);
  await page.keyboard.press("Enter");
  await wait(500);
  const after = { note: await shownNote(page), rows: (await shownRows(page)).length };
  check("Enter again while a picked row converts opens nothing and asks nothing", JSON.stringify(after) === '{"note":"","rows":0}' && suggests.length === 1 && submits.length === 1, JSON.stringify({ after, suggests, submits }));
  await context.close();
}

// The page's clock stands still, so a call sent before the answer is one sent without the typing pause.
{
  const { page, context, submits, suggests, problems } = await openLanding({ suggest: () => ({ rows: SUGGESTED_ROWS, delay: 800 }), beforeLoad: installClock });
  await stopClock(page);
  await page.fill("#url", "blinding lig");
  await page.keyboard.press("Enter");
  const sent = await settled(() => suggests.length, 1);
  const finding = { note: await shownNote(page), told: await toldNote(page), spins: await page.$eval(".suggest .note", (note) => getComputedStyle(note, "::after").animationName).catch(() => null), rows: (await shownRows(page)).length, focus: await page.evaluate(() => document.activeElement.id) };
  // The answer's 800 ms run on the real clock.
  await rowsShow(page);
  const shown = await shownRows(page);
  const after = { note: await shownNote(page), expanded: await page.locator("#url").getAttribute("aria-expanded") };
  check(`Enter before the rows asks for them at once, says "Finding songs" with a spinner, then shows them with the first highlighted, and bops nothing`, sent === 1 && JSON.stringify(finding) === JSON.stringify({ note: FINDING, told: FINDING, spins: "spin", rows: 0, focus: "url" }) && shown.length === 5 && shown[0].on && after.note === "" && after.expanded === "true" && submits.length === 0 && problems.length === 0, JSON.stringify({ sent, finding, shown, after, submits, problems }));
  await page.keyboard.press("Enter");
  await settled(() => submits.length, 1);
  check(`after Enter before the rows, Enter picks the first row`, JSON.stringify(submits) === JSON.stringify([SUGGESTED_ROWS[0].link]), JSON.stringify(submits));
  await context.close();
}

{
  const { page, context, suggests } = await openLanding();
  await type(page, "bl");
  await wait(700);
  const short = suggests.length;
  await page.fill("#url", "");
  await paste(page, "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC");
  await wait(400);
  check("fewer than three characters, or a pasted link, send no suggestion call", short === 0 && suggests.length === 0, JSON.stringify(suggests));
  await context.close();
}

{
  const { page, context, submits, suggests } = await openLanding({ suggest: (words) => (words === "blinding light" ? { rows: SUGGESTED_ROWS.slice(1), delay: 800 } : { rows: SUGGESTED_ROWS, delay: 0 }) });
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.type("ht");
  await page.keyboard.press("Enter");
  const finding = { note: await shownNote(page), rows: (await shownRows(page)).length };
  await page.keyboard.press("Enter");
  await rowsShow(page);
  const shown = await shownRows(page);
  check("Enter after the words changed, before new rows show, takes the old rows away, asks for the new words' rows and bops nothing, also when pressed again", JSON.stringify(finding) === JSON.stringify({ note: FINDING, rows: 0 }) && JSON.stringify(suggests) === JSON.stringify(["blinding lig", "blinding light"]) && shown.length === 4 && shown[0].link === SUGGESTED_ROWS[1].link && shown[0].on && submits.length === 0, JSON.stringify({ finding, suggests, shown, submits }));
  await page.keyboard.press("Enter");
  await settled(() => submits.length, 1);
  check("Enter then picks the first of the new rows", JSON.stringify(submits) === JSON.stringify([SUGGESTED_ROWS[1].link]), JSON.stringify(submits));
  await context.close();
}

{
  const { page, context, submits } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  const reopened = { rows: (await shownRows(page)).length, on: await highlighted(page) };
  check("Enter on rows closed with Escape shows them again and bops nothing", JSON.stringify(reopened) === '{"rows":5,"on":0}' && submits.length === 0, JSON.stringify({ reopened, submits }));
  await context.close();
}

for (const typed of ["b", "bl"]) {
  const { page, context, submits, suggests } = await openLanding();
  await type(page, typed);
  await page.keyboard.press("Enter");
  await wait(500);
  const note = { shown: await shownNote(page), told: await toldNote(page), options: await page.locator(".suggest [role=option]").count(), expanded: await page.locator("#url").getAttribute("aria-expanded") };
  await page.keyboard.press("Enter");
  // A status region is read out when its text changes.
  const toldAgain = await toldNote(page);
  const asked = suggests.length;
  await page.keyboard.type("i");
  const afterTyping = { shown: await shownNote(page), told: await toldNote(page) };
  check(`Enter on ${JSON.stringify(typed)} says a song search needs 3 letters, again on a second Enter, asks nothing and posts nothing, and typing on takes the note away`, JSON.stringify(note) === JSON.stringify({ shown: KEEP_TYPING, told: KEEP_TYPING, options: 0, expanded: "false" }) && toldAgain !== KEEP_TYPING && toldAgain.trim() === KEEP_TYPING && JSON.stringify(afterTyping) === '{"shown":"","told":""}' && asked === 0 && submits.length === 0, JSON.stringify({ note, toldAgain, afterTyping, asked, submits }));
  await context.close();
}

{
  const { page, context, submits } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  const box = page.getByRole("combobox", { name: "Song link" });
  const listbox = page.getByRole("listbox", { name: "Songs" });
  const named = [];
  for (const row of SUGGESTED_ROWS) named.push(await listbox.getByRole("option", { name: `${row.title} ${row.artist}` }).count());
  check("the box is a combobox that controls an open listbox of every row, each named by its title and artist", (await box.getAttribute("aria-expanded")) === "true" && (await box.getAttribute("aria-controls")) === (await listbox.getAttribute("id")) && named.every((count) => count === 1), JSON.stringify(named));
  const walk = [];
  for (const key of ["ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown", "ArrowUp"]) {
    await page.keyboard.press(key);
    walk.push(await highlighted(page));
  }
  const active = await box.getAttribute("aria-activedescendant");
  const activeLink = await page.$eval(`#${active}`, (row) => row.dataset.link).catch(() => null);
  check("arrow keys move the highlight through every row and wrap, and the box points at it", JSON.stringify(walk) === "[1,2,3,4,0,4]" && activeLink === SUGGESTED_ROWS[4].link, JSON.stringify({ walk, active, activeLink }));
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await wait(500);
  check("Enter picks the row the arrow keys reached", submits.length === 1 && submits[0] === SUGGESTED_ROWS[3].link, JSON.stringify(submits));
  await context.close();
}

{
  const { page, context, submits } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  const third = page.locator(`.suggest [data-link="${SUGGESTED_ROWS[2].link}"]`);
  await third.hover();
  const hovered = await highlighted(page);
  await third.click();
  await wait(500);
  check("hovering moves the highlight, and a click picks the row", hovered === 2 && submits.length === 1 && submits[0] === SUGGESTED_ROWS[2].link, JSON.stringify({ hovered, submits }));
  await context.close();
}

{
  const { page, context, submits } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Escape");
  const closed = await page.locator(".suggest").isHidden();
  await page.keyboard.press("ArrowDown");
  const reopened = await page.locator(".suggest").isVisible();
  await page.evaluate(() => document.getElementById("url").blur());
  await wait(400);
  const blurred = await page.locator(".suggest").isHidden();
  check("Escape closes the suggestions, an arrow key opens them again, leaving the box closes them", closed && reopened && blurred && submits.length === 0, JSON.stringify({ closed, reopened, blurred, submits }));
  await context.close();
}

{
  // The first call answers late, after the second was sent: only the second's rows may show.
  const { page, context, suggests } = await openLanding({ suggest: (words) => (words === "blinding" ? { rows: SUGGESTED_ROWS.slice(0, 1), delay: 1500 } : { rows: SUGGESTED_ROWS.slice(3), delay: 0 }) });
  await type(page, "blinding");
  await wait(450);
  await page.keyboard.type(" lig", { delay: 60 });
  await wait(2000);
  const shown = await shownRows(page);
  check("a newer call cancels the one still running", JSON.stringify(suggests) === JSON.stringify(["blinding", "blinding lig"]) && shown.length === 2 && shown[0].link === SUGGESTED_ROWS[3].link, JSON.stringify({ suggests, shown }));
  await context.close();
}

{
  const { page, context, submits, suggests } = await openLanding({ suggest: () => ({ rows: [], delay: 0 }) });
  await type(page, "qwxzv plmkj");
  const typing = await settled(() => shownNote(page), NO_SONG);
  const told = await toldNote(page);
  const listbox = { options: await page.getByRole("option").count(), expanded: await page.locator("#url").getAttribute("aria-expanded"), active: await page.locator("#url").getAttribute("aria-activedescendant") };
  await page.keyboard.press("Enter");
  await wait(300);
  const entered = await shownNote(page);
  await page.evaluate(() => document.getElementById("url").blur());
  await wait(400);
  const blurred = await shownNote(page);
  await page.focus("#url");
  const refocused = await shownNote(page);
  check("words that fit no song say so in the panel while typing and after Enter, read out and not an option; leaving the box hides the note, coming back shows it", typing === NO_SONG && told === NO_SONG && JSON.stringify(listbox) === '{"options":0,"expanded":"false","active":null}' && entered === NO_SONG && blurred === "" && refocused === NO_SONG && suggests.length === 1 && submits.length === 0 && (await page.locator(".error").count()) === 0, JSON.stringify({ typing, told, listbox, entered, blurred, refocused, suggests, submits }));
  await context.close();
}

for (const [refusal, note, why] of [
  ["limit", "Hold your horses. Try again in a minute, or paste a link.", "past the visitor limit"],
  ["down", "Song search isn't working right now. Try again in a minute, or paste a link.", "while Deezer isn't answering"],
]) {
  {
    let refused = true;
    const { page, context, submits, suggests, problems } = await openLanding({ suggest: () => ({ rows: refused ? refusal : SUGGESTED_ROWS, delay: 0 }) });
    await type(page, "blinding lig");
    const typing = await settled(() => shownNote(page), note);
    const told = await toldNote(page);
    const listbox = { options: await page.getByRole("option").count(), expanded: await page.locator("#url").getAttribute("aria-expanded"), active: await page.locator("#url").getAttribute("aria-activedescendant") };
    await page.keyboard.press("Enter");
    const asked = await settled(() => suggests.length, 2);
    const entered = { note: await settled(() => shownNote(page), note), told: await toldNote(page) };
    await type(page, "h");
    await wait(150);
    const typingOn = await shownNote(page);
    await settled(() => suggests.length, 3);
    refused = false;
    await type(page, "t");
    await page.waitForSelector(".suggest:not([hidden]) [role=option]", { timeout: 3000 }).catch(() => {});
    const shown = await shownRows(page);
    const after = await shownNote(page);
    check(
      `${why} the panel says "${note}" while typing and after Enter, read out, with no option to highlight or pick; it stays while typing on, and new words that get rows show the rows`,
      typing === note && told === note && JSON.stringify(listbox) === '{"options":0,"expanded":"false","active":null}' && asked === 2 && JSON.stringify(entered) === JSON.stringify({ note, told: note }) && typingOn === note && shown.length === 5 && shown[0].on && after === "" && submits.length === 0 && problems.length === 0,
      JSON.stringify({ typing, told, listbox, asked, entered, typingOn, shown, after, submits, problems }),
    );
    await context.close();
  }
  {
    const { page, context, submits } = await openLanding({ suggest: () => ({ rows: refusal, delay: 0 }) });
    await type(page, "blinding lig");
    const shownFirst = await settled(() => shownNote(page), note);
    await page.keyboard.press("ControlOrMeta+A");
    await paste(page, SPOTIFY_LINK);
    await settled(() => submits.length, 1);
    check(`${why} a pasted link still bops while the note shows`, shownFirst === note && JSON.stringify(submits) === JSON.stringify([SPOTIFY_LINK]), JSON.stringify({ shownFirst, submits }));
    await context.close();
  }
}

{
  const { page, context } = await openLanding({ failed: "qwxzv" });
  const before = await page.locator("#error").count();
  await page.focus("#url");
  await page.keyboard.press("End");
  await page.keyboard.type(" p");
  check("typing removes an old error line", before === 1 && (await page.locator("#error").count()) === 0 && (await page.locator("#url").getAttribute("aria-describedby")) === null);
  await context.close();
}

for (const [name, options] of [
  ["the record", {}],
  ["the record on a wide screen", { viewport: { width: 1280, height: 800 } }],
]) {
  const { page, context } = await openLanding(options);
  const where = () => page.$$eval(".field, .deck", (all) => all.map((element) => { const r = element.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(","); }).join(" "));
  await page.focus("#url");
  const before = await where();
  await page.keyboard.type("blinding lig", { delay: 60 });
  await page.waitForSelector(".suggest:not([hidden])", { timeout: 3000 }).catch(() => {});
  await wait(700);
  const panel = await page.$eval(".suggest", (element) => {
    const r = element.getBoundingClientRect();
    const middle = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { top: Math.round(r.top), onTop: !!middle && element.contains(middle), fieldBottom: Math.round(document.querySelector(".field").getBoundingClientRect().bottom) };
  });
  const scrolled = await page.evaluate(() => window.scrollY);
  check(`over ${name}, the suggestions float under the box and on top, and nothing on the page moves`, before === (await where()) && scrolled === 0 && panel.onTop && panel.top > panel.fieldBottom && panel.top - panel.fieldBottom <= 10, JSON.stringify({ before, after: await where(), panel, scrolled }));
  await context.close();
}

{
  // A phone's keyboard leaves about half the screen: the rows must scroll into what still shows.
  const { page, context } = await openLanding({ viewport: { width: 390, height: 420 } });
  await typeUntilSuggested(page, "blinding lig");
  await wait(300);
  const fit = await page.evaluate(() => ({ panel: Math.round(document.querySelector(".suggest").getBoundingClientRect().bottom), box: Math.round(document.getElementById("url").getBoundingClientRect().top), height: window.innerHeight }));
  await page.keyboard.press("ArrowUp");
  const last = await page.$eval(".suggest [role=option]:last-child", (row) => Math.round(row.getBoundingClientRect().bottom));
  check("with little of the screen showing, the rows scroll into view, the box stays in sight, and the arrow keys reach the last row", fit.panel <= fit.height && fit.box >= 0 && last <= fit.height, JSON.stringify({ ...fit, last }));
  await context.close();
}

{
  const { page, context, submits, suggests } = await openLanding({ script: false });
  await page.fill("#url", "blinding lig");
  await wait(700);
  const combobox = await page.getByRole("combobox").count();
  await page.keyboard.press("Enter");
  await page.waitForLoadState();
  await wait(300);
  check("without the script there is no combobox and no suggestion call, and Enter submits the words", combobox === 0 && suggests.length === 0 && submits.length === 1 && submits[0] === "blinding lig", JSON.stringify({ combobox, suggests, submits }));
  await context.close();
}

{
  const { page, context, problems } = await openLanding();
  const clear = page.locator("[data-clear]");
  const empty = await clear.isVisible();
  await typeUntilSuggested(page, "blinding lig");
  const typed = await clear.isVisible();
  check("the clear button shows only once the box holds text", !empty && typed, JSON.stringify({ empty, typed }));
  await clear.click();
  const cleared = await page.evaluate(() => ({ text: document.getElementById("url").value, focus: document.activeElement.id, rows: document.querySelectorAll(".suggest [role=option]").length, panelHidden: document.querySelector(".suggest").hidden }));
  // Pressed from the keyboard, the button itself has the focus: the script has to hand it back.
  await page.fill("#url", "bl");
  await clear.focus();
  await page.keyboard.press("Enter");
  const byKeyboard = await page.evaluate(() => ({ text: document.getElementById("url").value, focus: document.activeElement.id }));
  check("the clear button empties the box, takes the suggestions away and leaves the keyboard in the box, pressed with the mouse or from the keyboard", JSON.stringify(cleared) === '{"text":"","focus":"url","rows":0,"panelHidden":true}' && !(await clear.isVisible()) && JSON.stringify(byKeyboard) === '{"text":"","focus":"url"}' && problems.length === 0, JSON.stringify({ cleared, byKeyboard, problems }));
  await context.close();
}

{
  const { page, context, suggests } = await openLanding({ beforeLoad: installClock });
  await stopClock(page);
  await page.fill("#url", "blinding lig");
  await page.click("[data-clear]");
  await page.clock.runFor(1000);
  // Other words after the same pause do send a call, so the pause was long enough to send the first.
  await page.fill("#url", "blinding lights");
  await page.clock.runFor(1000);
  await settled(() => suggests.length, 1);
  await wait(200);
  check("the clear button drops the suggestion call that was about to go, and typing again sends one", JSON.stringify(suggests) === JSON.stringify(["blinding lights"]), JSON.stringify(suggests));
  await context.close();
}

{
  const { page, context } = await openLanding({ script: false });
  const submit = page.locator(BOP_BUTTON);
  const emptyDisabled = await submit.isDisabled();
  await page.fill("#url", "blinding lig");
  check("without the script there is no clear button, and the bop button is never disabled", !emptyDisabled && !(await submit.isDisabled()) && !(await page.locator("[data-clear]").isVisible()));
  await context.close();
}

{
  let answer;
  const held = new Promise((resolve) => (answer = resolve));
  const { page, context, submits, problems } = await openLanding({ held, answer: "refused", beforeLoad: installClock });
  const says = () => page.locator("form.convert .bopping:visible").textContent({ timeout: 100 }).catch(() => "");
  const box = () => page.$eval("form.convert", (form) => ({ busy: form.classList.contains("busy"), buttons: Array.from(form.querySelectorAll("button")).filter((button) => button.offsetParent !== null).map((button) => button.getAttribute("aria-label") ?? button.textContent.trim()), told: form.querySelector(".bopping[role=status]")?.textContent ?? null, panelHidden: form.querySelector(".suggest").hidden }));
  const rpm = () => turning(page, ".deck .platter");
  const idle = await rpm();
  // A paste is converted after a timeout, so the clock stops only once it has.
  await paste(page, SPOTIFY_LINK);
  await stopClock(page);
  const said = await settled(says, "bopping");
  const during = await box();
  await page.keyboard.type(" x");
  await page.keyboard.press("Enter");
  const enteredMeanwhile = await box();
  await page.clock.runFor(RECORD_SETTLES);
  const fast = await rpm();
  check('while a paste converts the box says "bopping" as text where the bop button was, read out, and typing or Enter meanwhile shows no row and posts nothing more', said === "bopping" && JSON.stringify(during) === '{"busy":true,"buttons":["Clear"],"told":"bopping","panelHidden":true}' && JSON.stringify(enteredMeanwhile) === JSON.stringify(during) && submits.length === 1, JSON.stringify({ said, during, enteredMeanwhile, submits }));
  answer();
  await settled(async () => (await box()).busy, false);
  await page.clock.runFor(RECORD_SETTLES);
  check("the landing page's record turns at 2 rpm, at 16 rpm while a paste converts, and at 2 rpm again once the paste is refused", JSON.stringify([idle, fast, await rpm()]) === "[[2],[16],[2]]" && problems.length === 0, JSON.stringify({ idle, fast, after: await rpm(), problems }));
  await context.close();
}

{
  // What a browser may do on a fresh back/forward load: the field's text is back, and no input
  // event fired. Playwright's Chromium can't be made to, so the check puts the text back and fires
  // pageshow itself.
  const { page, context, suggests, submits, problems } = await openLanding();
  await page.evaluate(() => {
    document.getElementById("url").value = "blinding lights";
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: false }));
  });
  await page.focus("#url");
  await page.keyboard.press("Enter");
  await rowsShow(page);
  const shown = (await shownRows(page)).length;
  check("Enter on words the browser put back on back/forward asks for their rows and shows them", JSON.stringify(suggests) === '["blinding lights"]' && shown === 5 && submits.length === 0 && problems.length === 0, JSON.stringify({ suggests, shown, submits, problems }));
  await context.close();
}

{
  // The page left for the bop page is busy, and the bfcache gives it back as it was left. Here the
  // post is never answered, so the box stays busy; the check fires pageshow itself, as a real
  // back/forward in Playwright's Chromium may give a fresh page instead.
  const neverAnswered = new Promise(() => {});
  const { page, context, posts, suggests, problems } = await openLanding({ held: neverAnswered, beforeLoad: installClock });
  await stopClock(page);
  await page.fill("#url", SPOTIFY_LINK);
  await page.keyboard.press("Enter");
  await page.clock.runFor(RECORD_SETTLES);
  const busy = await page.$eval("form.convert", (form) => form.classList.contains("busy"));
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await page.clock.runFor(RECORD_SETTLES);
  const restored = await page.$eval("form.convert", (form) => ({ busy: form.classList.contains("busy"), bopping: form.querySelector(".bopping").checkVisibility(), text: form.elements.url.value }));
  const rpm = await turning(page, ".deck .platter");
  await page.clock.resume();
  await page.fill("#url", "");
  await typeUntilSuggested(page, "blinding lig");
  const shown = (await shownRows(page)).length;
  await page.keyboard.press("Enter");
  await settled(() => posts.length, 2);
  check("a busy paste box shown again from the back/forward cache is empty and ready: it no longer says \"bopping\", its record turns at 2 rpm, typed words get suggestions and Enter posts the highlighted row", busy && JSON.stringify(restored) === JSON.stringify({ busy: false, bopping: false, text: "" }) && JSON.stringify(rpm) === "[2]" && shown === 5 && JSON.stringify(suggests) === '["blinding lig"]' && posts.length === 2 && posts[1].by === "script" && posts[1].url === SUGGESTED_ROWS[0].link && problems.length === 0, JSON.stringify({ busy, restored, rpm, shown, suggests, posts, problems }));
  await context.close();
}

/** Copy's look, against Share's ink: whether it is filled, as the Maker's is. */
const copyLook = (page) =>
  page.evaluate(() => {
    const copy = document.querySelector(".pass-on [data-copy]");
    const ink = getComputedStyle(document.querySelector(".pass-on [data-share]")).color;
    const style = getComputedStyle(copy);
    return { filled: copy.classList.contains("filled"), inkBackground: style.backgroundColor === ink, clear: style.backgroundColor === "rgba(0, 0, 0, 0)", visible: copy.checkVisibility() };
  });
const landsOnBopPage = (page) => settled(() => page.url(), PAGE);

{
  const { page, context, posts, loads, problems } = await openLanding();
  await paste(page, SPOTIFY_LINK);
  const now = await landsOnBopPage(page);
  await page.waitForLoadState();
  const maker = await copyLook(page);
  const bopPageLoads = loads.filter((url) => url.startsWith(PAGE));
  check("a pasted link ends on its bop page, opened once, with Copy filled and the address bar showing the plain short link", now === PAGE && JSON.stringify(bopPageLoads) === JSON.stringify([ARRIVAL]) && maker.filled && maker.inkBackground && maker.visible && JSON.stringify(posts) === JSON.stringify([{ by: "script", url: SPOTIFY_LINK }]) && problems.length === 0, JSON.stringify({ now, bopPageLoads, maker, posts, problems }));
  await page.reload();
  const receiver = await copyLook(page);
  check("reloading it shows both buttons outlined", page.url() === PAGE && !receiver.filled && receiver.clear && receiver.visible, JSON.stringify({ now: page.url(), receiver }));
  await context.close();
}

{
  const { page, context, posts, loads, problems } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  const now = await landsOnBopPage(page);
  await page.waitForLoadState();
  const maker = await copyLook(page);
  check("a picked Suggestion ends on its bop page, opened once, with Copy filled and the plain short link in the address bar", now === PAGE && loads.filter((url) => url.startsWith(PAGE)).length === 1 && maker.filled && JSON.stringify(posts) === JSON.stringify([{ by: "script", url: SUGGESTED_ROWS[0].link }]) && problems.length === 0, JSON.stringify({ now, loads, maker, posts, problems }));
  await context.close();
}

{
  // Apple Music is saved and has only a search link, so a Receiver would be Auto-opened on its real link arriving.
  const { page, context, problems } = await openLanding({
    cookie: "saved-music-app=apple",
    socket: (ws) => {
      ws.send(wire.snapshot());
      setTimeout(() => ws.send(APPLE_FOUND), 600);
      setTimeout(() => ws.send(wire.done()), 900);
    },
  });
  await paste(page, SPOTIFY_LINK);
  await landsOnBopPage(page);
  await appleTurnsReal(page, 5000).catch(() => {});
  await wait(500);
  const apple = await appleState(page);
  check("a Maker with a Saved music app stays on the bop page when that music app's real link arrives, which turns its button real", page.url() === PAGE && !apple.search && apple.href === APPLE && problems.length === 0, JSON.stringify({ now: page.url(), apple, problems }));
  await context.close();
}

{
  const { page, context, posts, problems } = await openLanding({ answer: "refused" });
  await paste(page, "https://example.com/x");
  await settled(() => page.locator("#error").count(), 1);
  const shown = await page.evaluate(() => {
    const input = document.getElementById("url");
    return { error: document.getElementById("error")?.textContent ?? null, role: document.getElementById("error")?.getAttribute("role") ?? null, text: input.value, describedBy: input.getAttribute("aria-describedby"), busy: input.form.classList.contains("busy"), focus: document.activeElement.id };
  });
  check("a refused paste shows its message under the box, read out, with the paste still in the box and the box ready", JSON.stringify(shown) === JSON.stringify({ error: REFUSED, role: "alert", text: "https://example.com/x", describedBy: "error", busy: false, focus: "url" }) && page.url() === LANDING && posts.length === 1 && problems.length === 0, JSON.stringify({ shown, now: page.url(), posts, problems }));
  await page.keyboard.type("y");
  check("typing takes the message away", (await page.locator("#error").count()) === 0 && (await page.locator("#url").getAttribute("aria-describedby")) === null);
  await context.close();
}

{
  const { page, context, posts } = await openLanding({ script: false, answer: "refused" });
  await page.fill("#url", "https://example.com/x");
  await page.keyboard.press("Enter");
  await page.waitForLoadState();
  const shown = { error: await page.locator("#error").textContent().catch(() => null), text: await page.inputValue("#url").catch(() => null) };
  check("without the script a refused paste shows its message under the box, with the paste still in it", JSON.stringify(shown) === JSON.stringify({ error: REFUSED, text: "https://example.com/x" }) && JSON.stringify(posts) === JSON.stringify([{ by: "form", url: "https://example.com/x" }]), JSON.stringify({ shown, posts }));
  await context.close();
}

{
  const { page, context, posts } = await openLanding({ script: false });
  await page.fill("#url", SPOTIFY_LINK);
  await page.keyboard.press("Enter");
  await page.waitForLoadState();
  const title = await page.locator("h1.title").textContent().catch(() => null);
  check("without the script a submitted link ends on its bop page", title === "Never Gonna Give You Up" && JSON.stringify(posts) === JSON.stringify([{ by: "form", url: SPOTIFY_LINK }]), JSON.stringify({ title, now: page.url(), posts }));
  await context.close();
}

{
  const { page, context, suggests, problems } = await openLanding();
  await paste(page, SPOTIFY_LINK);
  await landsOnBopPage(page);
  await page.waitForLoadState();
  await page.goBack();
  await page.waitForLoadState();
  await settled(() => page.url(), LANDING);
  const back = await page.evaluate(() => {
    const input = document.getElementById("url");
    return { text: input.value, busy: input.form.classList.contains("busy"), errors: document.querySelectorAll(".error").length };
  });
  await typeUntilSuggested(page, "blinding lig");
  const rows = (await shownRows(page)).length;
  check("back from the bop page shows the paste box empty and ready", page.url() === LANDING && JSON.stringify(back) === '{"text":"","busy":false,"errors":0}' && rows === 5 && JSON.stringify(suggests) === '["blinding lig"]' && problems.length === 0, JSON.stringify({ now: page.url(), back, rows, suggests, problems }));
  await context.close();
}

{
  const { page, context, posts } = await openLanding({ answer: "fail-fetch" });
  await paste(page, SPOTIFY_LINK);
  await settled(() => posts.length, 2);
  const now = await landsOnBopPage(page);
  check("a paste whose post fails is submitted again as a plain form, and ends on the bop page", JSON.stringify(posts) === JSON.stringify([{ by: "script", url: SPOTIFY_LINK }, { by: "form", url: SPOTIFY_LINK }]) && now === PAGE, JSON.stringify({ posts, now }));
  await context.close();
}

{
  const { page, context, posts } = await openLanding({ answer: "fail-fetch" });
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  await settled(() => posts.length, 2);
  await page.waitForLoadState();
  const link = SUGGESTED_ROWS[0].link;
  check("a picked song whose post fails is submitted as a plain form, with its link put in the box", JSON.stringify(posts) === JSON.stringify([{ by: "script", url: link }, { by: "form", url: link }]), JSON.stringify(posts));
  await context.close();
}

await browser.close();
process.exit(failed ? 1 : 0);
