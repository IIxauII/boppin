// Drives a real browser against the live site and takes the screenshots for the screenshots branch.
// usage: node tools/live-browser/live-browser.ts <base> <song-link> <out-dir>
import { mkdirSync } from "node:fs";
import { chromium, type Cookie } from "playwright";
import { CATALOG_IDS } from "../catalog-ids.ts";

interface Button {
  readonly musicApp: string;
  readonly search: boolean;
  readonly href: string;
}

type Problem = readonly [what: string, musicApps: readonly string[]];

/**
 * What keeps the buttons from being each Catalog music app once, each with an https link; empty when nothing does.
 */
function catalogMismatch(buttons: readonly Button[]): string {
  const names = buttons.map((button) => button.musicApp);
  const problems = {
    missing: CATALOG_IDS.filter((musicApp) => !names.includes(musicApp)).toSorted(),
    "not in the Catalog": names.filter((musicApp) => !CATALOG_IDS.includes(musicApp)).toSorted(),
    twice: [...new Set(names.filter((musicApp, index) => names.indexOf(musicApp) !== index))].toSorted(),
    "no https link": buttons.filter((button) => !button.href.startsWith("https://")).map((button) => button.musicApp),
  };
  return Object.entries(problems)
    .filter(([, musicApps]: Problem) => musicApps.length > 0)
    .map(([what, musicApps]: Problem) => `${what} ${JSON.stringify(musicApps)}`)
    .join("; ");
}

const [base = "", link = "", out = ""] = process.argv.slice(2);
if (base === "" || link === "" || out === "") {
  console.error("usage: node tools/live-browser/live-browser.ts <base> <song-link> <out-dir>");
  process.exit(2);
}
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
// Headless Chromium calls itself HeadlessChrome, and boppin.de's bot challenge answers that name with 403.
const asked = await browser.newPage();
const userAgent = (await asked.evaluate(() => navigator.userAgent)).replace("HeadlessChrome", "Chrome");
await asked.close();
const failed: string[] = [];
const check = (name: string, passed: boolean, detail: string) => {
  if (!passed) failed.push(name);
  console.log(`[${passed ? "PASS" : "FAIL"}] browser · ${name}: ${detail}`);
};

const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light", userAgent });
const page = await desktop.newPage();
const landing = await page.goto(`${base}/`);
check("landing page", landing?.status() === 200, `GET ${base}/ -> ${landing?.status()}`);
const started = Date.now();
await page.locator("#url").focus();
await page.evaluate((value) => {
  const input = document.querySelector<HTMLInputElement>("#url");
  if (input === null) throw new Error("the landing page has no paste box");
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
    const img = document.querySelector<HTMLImageElement>(".art img");
    return img !== null && img.complete && img.naturalWidth > 0;
  })(),
  buttons: [...document.querySelectorAll<HTMLAnchorElement>(".bop-page-wrap a.music-app")].map((a): Button => ({
    musicApp: a.dataset.musicApp ?? "",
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
    (mismatch
      ? `; against the Catalog's ${CATALOG_IDS.length} music apps: ${mismatch}`
      : ", one per Catalog music app"),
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
const cookie = cookies.find((entry: Readonly<Cookie>) => entry.name === "saved-music-app");
check(
  "cookie set",
  cookie !== undefined && cookie.value === real && cookie.httpOnly && cookie.secure && cookie.sameSite === "Lax",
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

const SCHEMES = ["light", "dark"] as const;
const sizes = {
  375: { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  1440: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
for (const [width, device] of Object.entries(sizes)) {
  for (const scheme of SCHEMES) {
    const context = await browser.newContext({ ...device, colorScheme: scheme, userAgent });
    const shot = await context.newPage();
    for (const { name, path } of [
      { name: "landing", path: "/" },
      { name: "bop-page-maker", path: `/s/${id}?made=1` },
      { name: "bop-page", path: `/s/${id}` },
    ]) {
      await shot.goto(`${base}${path}`, { waitUntil: "networkidle" });
      await shot.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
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
process.exit(failed.length > 0 ? 1 : 0);
