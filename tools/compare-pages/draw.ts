import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Browser, chromium, type Page, type Route } from "playwright";
import { compareScreens } from "../compare/compare.ts";
import { type Answer } from "./answer.ts";
import { lineDifferences } from "./differences.ts";
import { elementLines } from "./element-lines.ts";

export interface Version {
  readonly tree: string;
  readonly answer: Answer;
}

export interface Pair {
  readonly main: Version;
  readonly here: Version;
}

const SCREENS = [390, 1280].flatMap((width) =>
  (["light", "dark"] as const).map((colorScheme) => ({ width, colorScheme })),
);
const HEIGHT = 900;
const PAIRS_AT_ONCE = 4;
const DRAWINGS = 3;

export async function pageDifferences(pairs: readonly Pair[], pictures: string): Promise<Map<string, string[]>> {
  const browser = await chromium.launch();
  try {
    const waiting = [...pairs];
    const found = new Map<string, string[]>();
    const compareNext = async () => {
      const tabs = await openTabs(browser);
      for (let pair = waiting.shift(); pair !== undefined; pair = waiting.shift())
        found.set(pair.here.answer.name, await differencesOf(tabs, pair, pictures));
    };
    await Promise.all(Array.from({ length: PAIRS_AT_ONCE }, compareNext));
    return found;
  } finally {
    await browser.close();
  }
}

/** A tab for each screen, as a page resized after it loaded doesn't always draw the same. */
async function openTabs(browser: Browser): Promise<ReadonlyMap<string, Page>> {
  const tabs = new Map<string, Page>();
  for (const { width, colorScheme } of SCREENS) {
    const viewport = { width, height: HEIGHT };
    // What the scripts do is the page checks' to judge, and their motion would never draw the same twice.
    const context = await browser.newContext({
      javaScriptEnabled: false,
      reducedMotion: "reduce",
      viewport,
      colorScheme,
    });
    tabs.set(`${width} px wide, ${colorScheme}`, await context.newPage());
  }
  return tabs;
}

async function differencesOf(
  tabs: ReadonlyMap<string, Page>,
  { main, here }: Pair,
  pictures: string,
): Promise<string[]> {
  const found: string[] = [];
  const [narrow] = tabs.values();
  if (narrow !== undefined)
    found.push(...lineDifferences("element", await elementsOf(narrow, main), await elementsOf(narrow, here)));
  for (const [screen, tab] of tabs) {
    const folder = join(pictures, `${here.answer.name}, ${screen}`.replaceAll(/\W+/gu, "-"));
    if (await drawnApart(tab, { main, here }, folder)) found.push(`picture: ${screen}`);
  }
  return found;
}

async function elementsOf(tab: Page, version: Version): Promise<string[]> {
  await open(tab, version);
  return tab.evaluate(elementLines);
}

async function picture(tab: Page, version: Version): Promise<Buffer> {
  await open(tab, version);
  await unfold(tab);
  return tab.screenshot({ fullPage: true, animations: "disabled" });
}

/** Chromium now and then draws a rounded corner a few shades off, so a picture differs only if every drawing does. */
async function drawnApart(tab: Page, { main, here }: Pair, folder: string): Promise<boolean> {
  for (let drawing = 1; ; drawing++) {
    const before = await picture(tab, main);
    const after = await picture(tab, here);
    if (before.equals(after)) return false;
    if (drawing < DRAWINGS) continue;
    await keep(folder, before, after);
    return true;
  }
}

async function keep(folder: string, before: Buffer, after: Buffer): Promise<void> {
  const folders = { references: join(folder, "main"), screens: join(folder, "here"), out: folder };
  await mkdir(folders.references, { recursive: true });
  await mkdir(folders.screens, { recursive: true });
  await writeFile(join(folders.references, "page.png"), before);
  await writeFile(join(folders.screens, "page.png"), after);
  await compareScreens(folders, { channel: 0, share: 0 });
}

async function open(tab: Page, version: Version): Promise<void> {
  await tab.unrouteAll();
  await tab.route("**/*", (route) => serve(route, version));
  await tab.goto(version.answer.url);
}

async function unfold(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const details of document.querySelectorAll("details")) details.open = true;
  });
}

function serve(route: Route, { tree, answer }: Version): Promise<void> {
  if (route.request().resourceType() === "document")
    return route.fulfill({ status: answer.status, headers: Object.fromEntries(answer.headers), body: answer.body });
  const url = new URL(route.request().url());
  const files = join(tree, "website/public");
  // Any cover is the icon: what matters is that both versions show the same one.
  const file = join(files, url.origin === new URL(answer.url).origin ? url.pathname : "apple-touch-icon.png");
  return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
}
