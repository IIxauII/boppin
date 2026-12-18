// Drives a real browser against the live site and takes the screenshots for the screenshots branch.
// usage: node tools/live-browser.mjs <base> <song-link> <out-dir>
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright";

// A bop page has a button for every music app in the Catalog. libs/catalog imports without file extensions,
// which Node can't load, so the Catalog is bundled first.
const bundleDir = mkdtempSync(join(tmpdir(), "live-browser-"));
const bundle = join(bundleDir, "catalog.mjs");
await build({
  entryPoints: [new URL("../libs/catalog/src/index.ts", import.meta.url).pathname],
  bundle: true,
  format: "esm",
  platform: "node",
  outfile: bundle,
  logLevel: "warning",
});
const { CATALOG } = await import(pathToFileURL(bundle).href);
rmSync(bundleDir, { recursive: true });
/** @type {string[]} */
const MUSIC_APPS = CATALOG.map((musicApp) => musicApp.id);

/**
 * What keeps the buttons from being each Catalog music app once, each with an https link; empty when nothing does.
 *
 * @param {{ musicApp: string; href: string }[]} buttons
 */
function catalogMismatch(buttons) {
  const names = buttons.map((button) => button.musicApp);
  const problems = {
    missing: MUSIC_APPS.filter((musicApp) => !names.includes(musicApp)).toSorted(),
    "not in the Catalog": names.filter((musicApp) => !MUSIC_APPS.includes(musicApp)).toSorted(),
    twice: [...new Set(names.filter((musicApp, index) => names.indexOf(musicApp) !== index))].toSorted(),
    "no https link": buttons.filter((button) => !button.href.startsWith("https://")).map((button) => button.musicApp),
  };
  return Object.entries(problems)
    .filter(([, musicApps]) => musicApps.length > 0)
    .map(([what, musicApps]) => `${what} ${JSON.stringify(musicApps)}`)
    .join("; ");
}

const [base = "", link = "", out = ""] = process.argv.slice(2);
if (base === "" || link === "" || out === "") {
  console.error("usage: node tools/live-browser.mjs <base> <song-link> <out-dir>");
  process.exit(2);
}
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
// Headless Chromium calls itself HeadlessChrome, and boppin.de's bot challenge answers that name with 403.
const asked = await browser.newPage();
const userAgent = (await asked.evaluate(() => navigator.userAgent)).replace("HeadlessChrome", "Chrome");
await asked.close();
let failed = false;
/** @type {(name: string, passed: boolean, detail: string) => void} */
const check = (name, passed, detail) => {
  if (!passed) failed = true;
  console.log(`[${passed ? "PASS" : "FAIL"}] browser · ${name}: ${detail}`);
};

const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light", userAgent });
const page = await desktop.newPage();
const landing = await page.goto(`${base}/`);
check("landing page", landing.status() === 200, `GET ${base}/ -> ${landing.status()}`);
const started = Date.now();
await page.locator("#url").focus();
await page.evaluate((value) => {
  const input = document.querySelector("#url");
  input.value = value;
  input.dispatchEvent(new ClipboardEvent("paste", { bubbles: true }));
}, link);
await page
  .waitForURL((url) => /^\/s\/[0-9A-Za-z]{8}$/u.test(url.pathname) && url.search === "", { timeout: 45000 })
  .catch(() => {});
const id = new URL(page.url()).pathname.slice("/s/".length);
const copyFilled = await page
  .locator(".pass-on [data-copy].filled")
  .isVisible()
  .catch(() => false);
check(
  "paste lands on the bop page as the Maker",
  /^[0-9A-Za-z]{8}$/u.test(id) && copyFilled,
  `pasted ${link} -> ${page.url()} after ${Date.now() - started} ms, Copy filled: ${copyFilled}`,
);

await page.goto(`${base}/s/${id}`);
const bopPage = await page.evaluate(() => ({
  title: document.querySelector("h1.title")?.textContent,
  artist: document.querySelector(".artist")?.textContent,
  coverLoaded: (() => {
    const img = document.querySelector(".art img");
    return img !== null && img.complete === true && img.naturalWidth > 0;
  })(),
  buttons: [...document.querySelectorAll(".bop-page-wrap a.music-app")].map((a) => ({
    musicApp: a.dataset.musicApp,
    search: a.classList.contains("is-search"),
    href: a.href,
  })),
}));
const mismatch = catalogMismatch(bopPage.buttons);
const shown = JSON.stringify({
  ...bopPage,
  buttons: bopPage.buttons.map((button) => button.musicApp + (button.search ? "(search)" : "")),
});
check(
  "bop page",
  Boolean(bopPage.title) && bopPage.coverLoaded && !mismatch,
  shown +
    (mismatch ? `; against the Catalog's ${MUSIC_APPS.length} music apps: ${mismatch}` : ", one per Catalog music app"),
);

// Save a music app the way a person does: open the song in it, then press the save offer's Yes link.
const real = (bopPage.buttons.find((button) => !button.search && button.musicApp !== "spotify") ?? bopPage.buttons[0])
  ?.musicApp;
const opened = desktop.waitForEvent("page");
await page.click(`.bop-page-wrap a.music-app[data-music-app="${real}"]`);
await (await opened).close();
await page.waitForSelector(".save-offer:not([hidden])");
const offered = await page.textContent("[data-save-offer-name]");
await Promise.all([page.waitForURL(/[?&]saved=/u), page.click("[data-save-offer-yes]")]);
const confirmed = await page.textContent(".notice");
check(
  "the save offer saves the music app",
  Boolean(confirmed?.startsWith("Done.")),
  `offered ${JSON.stringify(offered)}; Yes -> ${page.url()}; notice ${JSON.stringify(confirmed)}`,
);
const cookies = await desktop.cookies(base);
const cookie = cookies.find((entry) => entry.name === "saved-music-app");
check(
  "cookie set",
  cookie?.value === real && cookie.httpOnly && cookie.secure && cookie.sameSite === "Lax",
  JSON.stringify(cookie),
);
// The page asks, not Playwright's own client (`desktop.request`): that one asks from Node, which the bot
// challenge answers with 403 whatever its user agent. With `fetch`, told not to follow: the music app's
// own site, where the redirect leads, is never loaded. The page's script sees nothing of such an answer,
// so it is read off the network.
const [second] = await Promise.all([
  page.waitForResponse((response) => response.url() === `${base}/s/${id}`, { timeout: 30000 }).catch(() => null),
  page.evaluate(
    (url) =>
      fetch(url, { redirect: "manual" }).then(
        () => null,
        () => null,
      ),
    `${base}/s/${id}`,
  ),
]);
check(
  "second visit redirects",
  second?.status() === 302,
  `GET /s/${id} with cookie -> ${second?.status()} Location: ${second?.headers()["location"]}`,
);
await desktop.close();

const sizes = {
  375: { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  1440: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
for (const [width, device] of Object.entries(sizes)) {
  for (const scheme of ["light", "dark"]) {
    const context = await browser.newContext({ ...device, colorScheme: scheme, userAgent });
    const shot = await context.newPage();
    for (const [name, path] of [
      ["landing", "/"],
      ["bop-page-maker", `/s/${id}?made=1`],
      ["bop-page", `/s/${id}`],
    ]) {
      await shot.goto(`${base}${path}`, { waitUntil: "networkidle" });
      await shot.evaluate(() => document.activeElement?.blur());
      await shot.screenshot({
        path: `${out}/${name}-${width}-${scheme}.png`,
        fullPage: width === "375" && name !== "landing",
      });
    }
    await context.close();
  }
}
console.log(`screenshots written to ${out}`);

await browser.close();
process.exit(failed ? 1 : 0);
