// The website's tests run no browser, so the checks are the only place the bop page's and the
// landing page's scripts run before a deploy. Playwright routes stand in for the socket,
// the links endpoint, the paste and suggest endpoints, and every address outside the site.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import {
  expect,
  test as base,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
  type WebSocketRoute,
} from "@playwright/test";
import type { LiveLink } from "@boppin/bop";
import type { SuggestRefusal } from "@boppin/paste";
import type * as render from "./render";
import type { StoreListing } from "../src/contact";
import { RULES, TIMES } from "../src/look";

export { expect };

export type Site = typeof render;
type Viewport = { width: number; height: number };

declare global {
  interface Window {
    changedOutsideApple: string[];
    heldFade: Promise<{ fades: number; go: number; find: number }>;
    fades: Animation[];
    shared?: ShareData | undefined;
    realClipboard: Clipboard;
    pointerAt?: string;
    coverShown: boolean[];
  }
}

export const PHONE: Viewport = { width: 390, height: 844 };
export const DESKTOP: Viewport = { width: 1280, height: 800 };
export const PHONE_AND_DESKTOP = [PHONE, DESKTOP];

/** The page's own fill and ink in each colour scheme, as `getComputedStyle` gives them. */
export const PAGE_COLOURS = {
  light: { background: "rgb(255, 255, 255)", ink: "rgb(0, 0, 0)" },
  dark: { background: "rgb(0, 0, 0)", ink: "rgb(255, 255, 255)" },
} as const;

/** A screen the landing page picks its layout for: the wide page needs a mouse (no touch) from 880 px wide. */
export type Screen = { name: string; viewport: Viewport; touch: boolean };
export const PHONE_WITH_TOUCH: Screen = { name: "a phone", viewport: PHONE, touch: true };
export const WIDE_TOUCH_SCREEN: Screen = { name: "a wide touch screen", viewport: DESKTOP, touch: true };
export const DESKTOP_WITH_A_MOUSE: Screen = { name: "a desktop with a mouse", viewport: DESKTOP, touch: false };
const NARROW_DESKTOP_WINDOW: Screen = {
  name: "a desktop window under 880 px",
  viewport: { width: 800, height: 700 },
  touch: false,
};
/** Every screen but the desktop with a mouse gets the phone's pick. */
export const PHONES_PICK_SCREENS = [PHONE_WITH_TOUCH, WIDE_TOUCH_SCREEN, NARROW_DESKTOP_WINDOW];
export const SCREENS = [...PHONES_PICK_SCREENS, DESKTOP_WITH_A_MOUSE];

declare global {
  interface Window {
    keyboardStandIn: {
      raise: (height: number, scrolledBy: number, pannedBy: number) => void;
      lower: () => void;
      zoom: (scale: number) => void;
    };
    scrolledByPage: number;
  }
}

/**
 * Stands in for a phone's keyboard, as the prototype's Chromium run did (#255): Chromium has none, so
 * `visualViewport` is replaced by one the check shrinks by the keyboard's height. Raising it does what
 * Safari on an iPhone was measured doing: the page may scroll by up to the keyboard's height, the
 * browser scrolls it to bring the focused box up, and then reports the keyboard. A browser may pan the
 * view over the page instead (`offsetTop`), which Chromium can't draw: a check reads what shows as
 * drawn that much higher. `scrolledByPage` counts the page's own calls to `scrollTo`.
 */
async function installKeyboardStandIn(context: BrowserContext) {
  await context.addInitScript(() => {
    let covered = 0;
    let panned = 0;
    let scale = 1;
    const view = new EventTarget();
    const reads: Record<string, () => number> = {
      width: () => innerWidth,
      height: () => innerHeight - covered,
      offsetTop: () => panned,
      offsetLeft: () => 0,
      pageTop: () => scrollY + panned,
      pageLeft: () => scrollX,
      scale: () => scale,
    };
    for (const [name, read] of Object.entries(reads)) Object.defineProperty(view, name, { get: read });
    Object.defineProperty(window, "visualViewport", { value: view, configurable: true });
    const browserScrolls = window.scrollTo.bind(window);
    window.scrolledByPage = 0;
    window.scrollTo = (to?: ScrollToOptions | number, top?: number) => {
      window.scrolledByPage++;
      if (typeof to === "number") browserScrolls(to, top ?? 0);
      else browserScrolls(to);
    };
    let room: HTMLElement | null = null;
    window.keyboardStandIn = {
      raise(height, scrolledBy, pannedBy) {
        covered = height;
        panned = pannedBy;
        room = document.createElement("div");
        room.style.height = `${height}px`;
        document.documentElement.append(room);
        browserScrolls(0, scrolledBy);
        view.dispatchEvent(new Event("resize"));
      },
      lower() {
        covered = 0;
        panned = 0;
        room?.remove();
        view.dispatchEvent(new Event("resize"));
      },
      zoom(to) {
        scale = to;
        view.dispatchEvent(new Event("resize"));
      },
    };
  });
}
/** A phone's keyboard, as high as an iPhone's with its suggestion bar, and how far Safari scrolled the page for it there. */
export const KEYBOARD = { height: 336, scrolls: 150 };
/**
 * Safari scrolls the page only for a focused box: `scrolls` is how far, 0 for a keyboard raised with no box
 * focused. `pans` is how far a browser pans the view instead, 0 in Safari.
 */
export const raiseKeyboard = (
  page: Page,
  { height, scrolls, pans = 0 }: { height: number; scrolls: number; pans?: number } = KEYBOARD,
) =>
  page.evaluate(
    (up) => {
      window.keyboardStandIn.raise(up.height, Math.min(up.scrolls, up.height), up.pans);
    },
    { height, scrolls, pans },
  );
/** The keyboard goes as the box loses its focus. */
export const lowerKeyboard = (page: Page) =>
  page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.keyboardStandIn.lower();
  });

// A clock the check moves by hand, so a wait of the page's script is exact and takes no real time:
// `installClock` before the page loads, `stopClock` once it has, and from then on the page's timers
// and frames run only in `page.clock.runFor`. CSS animations and the clipboard keep to real time.
export const installClock = (context: BrowserContext) => context.clock.install();
export const stopClock = (page: Page) => page.clock.pauseAt(Date.now() + 1000);
/** Runs a stopped clock on until the page has been open for `ms`, as its script counts it. */
export async function runClockTo(page: Page, ms: number) {
  await page.clock.runFor(ms - (await page.evaluate(() => performance.now())));
}
/**
 * Until the landing page's record and wordmark stand still: their moves and the record's entry run in
 * real time. The record's turning never ends, so it isn't waited for.
 */
export const whenStill = (page: Page) =>
  page.evaluate(async () => {
    const moving = [".deck", ".hero"]
      .flatMap((selector) => document.querySelector(selector)!.getAnimations({ subtree: true }))
      .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.all(moving.map((animation) => animation.finished.catch(() => {})));
  });
/** Longer than the record takes to reach any speed and straighten, and a nudge to fade; shorter than the wait's give-up. */
export const RECORD_SETTLES = RULES.giveUp - 500;
export const CLIPBOARD_ALLOWED = ["clipboard-read", "clipboard-write"];
export const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
/** Where each selector's first element is in the window, to whole pixels. */
export async function boxes<Name extends string>(page: Page, selectors: Record<Name, string>) {
  const measured = await page.evaluate(
    (all) =>
      all.map(([name, selector]) => {
        const r = document.querySelector(selector)!.getBoundingClientRect();
        const box = {
          left: Math.round(r.left),
          right: Math.round(r.right),
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          width: Math.round(r.width),
          middle: Math.round(r.left + r.width / 2),
        };
        return [name, box] as const;
      }),
    Object.entries<string>(selectors),
  );
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Each of `selectors`' names came back with its box.
  return Object.fromEntries(measured) as Record<Name, (typeof measured)[number][1]>;
}
/** The speed in rpm of each turning the script runs on a record's platter: one, once the script took the record over. */
export const turning = (page: Page, platter: string) =>
  page.locator(platter).evaluate((element) => element.getAnimations().map((animation) => animation.playbackRate));

// A clicked music app button opens its music app in a new tab, and Auto-open goes to one: no check may reach a real one.
const noOutsideAddress = (context: BrowserContext) =>
  context.route(
    (url) => url.hostname !== "boppin.test",
    (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>A music app</title>" }),
  );

export const APPLE_BUTTON = 'a.music-app[data-music-app="apple"]';
export const appleState = (page: Page) =>
  page.locator(APPLE_BUTTON).evaluate((a: HTMLAnchorElement) => ({
    search: a.classList.contains("is-search"),
    href: a.href,
    go: Number(getComputedStyle(a.querySelector(".go")!).opacity),
    find: Number(getComputedStyle(a.querySelector(".find")!).opacity),
  }));
export const appleTurnsReal = (page: Page) => expect(page.locator(APPLE_BUTTON)).not.toHaveClass(/is-search/u);

export const COPY_LINK = ".pass-on [data-copy]";
export const SHARE = ".pass-on [data-share]";

interface BopPageOptions {
  cookie?: string | null;
  looking?: boolean;
  country?: string | null;
  script?: boolean;
  /** Renders a search link for every Catalog music app. */
  everyMusicAppASearch?: boolean;
  /** Another title, artist or album. */
  song?: render.Song;
  viewport?: Viewport;
  reducedMotion?: "reduce" | "no-preference";
  colorScheme?: "light" | "dark";
  permissions?: string[];
  /** Plays the Bop's object once the page opens its socket; `null` leaves the socket unrouted, so it fails to open. */
  socket?: ((ws: WebSocketRoute) => void) | null;
  /** The links the links endpoint answers. */
  links?: readonly LiveLink[];
  /** That answer comes only once this resolves. */
  linksHeld?: Promise<unknown>;
  /** Runs before the page loads. */
  beforeLoad?: (context: BrowserContext) => Promise<unknown>;
}

interface BopPage {
  page: Page;
  context: BrowserContext;
  /** The page's errors, thrown or logged. */
  problems: string[];
  seen: { sockets: number; linkFetches: number; closedByPage: boolean };
  /** The page's socket, once it opens one: the check plays the Bop's object on it. */
  live: Promise<WebSocketRoute>;
}

type PasteAnswering = "bop" | "refused" | "refused, can be tried again" | "fail-fetch" | "error page";

/** `delay` is how long the answer takes: milliseconds, or until a promise of the check's resolves. */
type Suggested = { rows: Site["SUGGESTED_ROWS"] | SuggestRefusal; delay: number | Promise<unknown> };

interface LandingOptions {
  script?: boolean;
  /** Its viewport, and a touch screen when it has one: the phone's pick at any width. Overrides `viewport`. */
  screen?: Screen;
  /** Stands in for a phone's keyboard: `raiseKeyboard` and `lowerKeyboard`. */
  keyboard?: boolean;
  reducedMotion?: "reduce" | "no-preference";
  colorScheme?: "light" | "dark";
  /** Opens the page on a failed paste of these words. */
  failed?: string | null;
  viewport?: Viewport;
  /** Answers a suggestion call. A link gets the paste mark. */
  suggest?: (words: string) => Suggested;
  /** The paste endpoint answers only once this resolves. */
  held?: Promise<unknown> | null;
  /**
   * How the paste endpoint answers: "bop" as the Worker answers a paste that makes the bop (JSON to
   * the script, the bop page to a form post), "refused" as it answers one it refuses that trying
   * again can't help, "refused, can be tried again" one it can, "error page" as another server between does, "fail-fetch" by failing the
   * script's post (a plain submit then gets the bop). A function answers each post in turn, counted from 0.
   */
  answer?: PasteAnswering | ((post: number) => PasteAnswering);
  /** The bop page is rendered with the Saved music app in this cookie. */
  cookie?: string | null;
  /** Plays the Bop's object for the bop page. */
  socket?: ((ws: WebSocketRoute) => void) | null;
}

interface Landing {
  page: Page;
  context: BrowserContext;
  /** What the paste box submitted to the paste endpoint. */
  submits: (string | null)[];
  /** The same, with which of the two sent each. */
  posts: { by: "script" | "form"; url: string | null }[];
  /** The words of each suggestion call. */
  suggests: (string | null)[];
  problems: string[];
  /** Each load of the landing page and the bop page. */
  loads: string[];
  /** The bop page's socket, once it opens one. */
  live: Promise<WebSocketRoute>;
}

export const LANDING = "https://boppin.test/";

/**
 * Serves a cover at `url`, any picture, or fails the tries `fails` names, counted from 1. Every other address
 * outside the site answers a page, which no image can show. Answers the tries so far.
 */
export async function serveCover(
  page: Pick<Page, "route">,
  url: string,
  fails: (tryNumber: number) => boolean = () => false,
): Promise<{ tries: number; at: number[] }> {
  const served = { tries: 0, at: [] as number[] };
  const picture = readFileSync(new URL("../public/apple-touch-icon.png", import.meta.url));
  await page.route(url, (route) => {
    served.tries += 1;
    served.at.push(Date.now());
    return fails(served.tries)
      ? route.fulfill({ status: 503 })
      : route.fulfill({ status: 200, contentType: "image/png", body: picture });
  });
  return served;
}

/** The files of public/ that openSite's server serves, by their path, with their content type. */
const PUBLIC_FILES: Record<string, string> = { "/apple-touch-icon.png": "image/png" };

interface SiteOptions {
  /** The Saved music app the browser has before the first page. */
  savedMusicApp?: string | null;
  script?: boolean;
  viewport?: Viewport;
  /** The path of the first page opened. */
  at?: string;
  /** The browser's user agent, which the server hands on to the page as the Worker does: Playwright's Chromium's when left out. */
  userAgent?: string;
  /** The browser's language, which it asks for in `Accept-Language`: Playwright's when left out. */
  locale?: string;
  colorScheme?: "light" | "dark";
  /** The store listings Settings shows: today's when left out. */
  storeListings?: readonly StoreListing[];
}

interface SitePages {
  page: Page;
  context: BrowserContext;
  origin: string;
  /** The browser's Saved music app now, from its cookie: null when it has none. */
  savedMusicApp: () => Promise<string | null>;
}
export const REFUSED =
  "boppin doesn't know that site. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.";
export const NOT_ANSWERING = "A music service isn't answering right now. Try again in a minute.";

type Fixtures = {
  newContext: (options: BrowserContextOptions) => Promise<BrowserContext>;
  openBopPage: (options?: BopPageOptions) => Promise<BopPage>;
  openLanding: (options?: LandingOptions) => Promise<Landing>;
  openSite: (options?: SiteOptions) => Promise<SitePages>;
};

export const test = base.extend<Fixtures, { site: Site }>({
  site: [
    async ({}, use) => {
      // src/ imports without file extensions, the way the Worker bundler wants, which Node can't load.
      // keepNames as the Worker's bundler has it, since a page script inlines the source of a function.
      // Playwright's own loader would rewrite that source: playwright.config.ts keeps it off this file, by its name.
      const bundleDir = mkdtempSync(join(tmpdir(), "page-checks-"));
      const bundle = join(bundleDir, "render.mjs");
      await build({
        entryPoints: [fileURLToPath(new URL("./render.ts", import.meta.url))],
        bundle: true,
        format: "esm",
        platform: "node",
        keepNames: true,
        outfile: bundle,
        logLevel: "warning",
      });
      // oxlint-disable-next-line typescript/no-unsafe-assignment -- The bundle is ./render.ts, built just above.
      const site: Site = await import(pathToFileURL(bundle).href);
      rmSync(bundleDir, { recursive: true });
      await use(site);
    },
    { scope: "worker" },
  ],

  // Playwright closes only the context of its own `page` after a check, and a check here may open two.
  newContext: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (options) => {
      const context = await browser.newContext(options);
      contexts.push(context);
      return context;
    });
    // The pages first: a context closed while a page is still on its way somewhere takes five seconds over its trace.
    await Promise.all(contexts.flatMap((context) => context.pages()).map((page) => page.close()));
    await Promise.all(contexts.map((context) => context.close()));
  },

  openBopPage: async ({ newContext, site }, use) => {
    await use(
      async ({
        cookie = null,
        looking = true,
        country = null,
        script = true,
        everyMusicAppASearch = false,
        song = {},
        viewport = PHONE,
        reducedMotion = "no-preference",
        colorScheme = "light",
        permissions = [],
        socket,
        links = [],
        linksHeld,
        beforeLoad,
      } = {}) => {
        const context = await newContext({
          reducedMotion,
          colorScheme,
          permissions,
          javaScriptEnabled: script,
          viewport,
        });
        await noOutsideAddress(context);
        await beforeLoad?.(context);
        const page = await context.newPage();
        const problems: string[] = [];
        const seen = { sockets: 0, linkFetches: 0, closedByPage: false };
        page.on("pageerror", (error) => problems.push(String(error)));
        page.on("console", (message) => {
          if (message.type() === "error") problems.push(message.text());
        });
        await page.route(`${site.PAGE}*`, async (route) =>
          route.fulfill(await site.render(route.request().url(), cookie, looking, country, everyMusicAppASearch, song)),
        );
        await page.route(site.LINKS, async (route) => {
          seen.linkFetches++;
          await linksHeld;
          await route.fulfill({ status: 200, contentType: "application/json", body: site.wire.links(links) });
        });
        const { promise: live, resolve: opened } = Promise.withResolvers<WebSocketRoute>();
        if (socket !== null) {
          await page.routeWebSocket(site.LIVE, (ws) => {
            seen.sockets++;
            ws.onClose(() => {
              seen.closedByPage = true;
            });
            socket?.(ws);
            opened(ws);
          });
        }
        await page.goto(site.PAGE);
        return { page, context, problems, seen, live };
      },
    );
  },

  // The landing page, Settings and /change, served as the Worker answers them by a server of the check's own on
  // localhost: Chromium fails a navigation that a route answers with a redirect, and a pick is one. Chromium keeps a
  // Secure cookie from http://localhost, so the browser's own cookie jar holds the Saved music app.
  openSite: async ({ newContext, site }, use) => {
    const servers: Server[] = [];
    await use(
      async ({
        savedMusicApp = null,
        script = true,
        viewport = PHONE,
        at = "/settings",
        colorScheme = "light",
        storeListings,
        ...reader
      } = {}) => {
        const pages: Record<
          string,
          (url: string, headers: Record<string, string>) => Promise<Awaited<ReturnType<Site["renderSettings"]>>>
        > = {
          "/": (url) => site.renderLanding(url),
          "/settings": (url, headers) => site.renderSettings(url, headers, storeListings),
          "/change": (url, headers) => site.renderChange(url, headers.cookie ?? null),
        };
        const serve = async (request: IncomingMessage, response: ServerResponse) => {
          const url = `http://${request.headers.host}${request.url}`;
          const { pathname } = new URL(url);
          // The request headers the pages read: the Worker hands each page the whole request.
          const headers = Object.fromEntries(
            (["cookie", "user-agent", "accept-language"] as const).flatMap((name) =>
              request.headers[name] === undefined ? [] : [[name, request.headers[name]]],
            ),
          );
          const answer = await pages[pathname]?.(url, headers);
          if (answer !== undefined) response.writeHead(answer.status, answer.headers).end(answer.body);
          // The Worker serves public/ for every other path, Settings' app icon among it.
          else if (pathname in PUBLIC_FILES)
            response
              .writeHead(200, { "Content-Type": PUBLIC_FILES[pathname]! })
              .end(readFileSync(new URL(`../public${pathname}`, import.meta.url)));
          else response.writeHead(404).end();
        };
        const server = createServer((request, response) => void serve(request, response));
        servers.push(server);
        await new Promise<void>((resolve) => {
          server.listen(0, "localhost", resolve);
        });
        const address = server.address();
        if (address === null || typeof address === "string") throw new Error("the server listens on no port");
        const origin = `http://localhost:${address.port}`;

        const context = await newContext({ javaScriptEnabled: script, viewport, colorScheme, ...reader });
        await context.route(
          (url) => url.origin !== origin,
          (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>Elsewhere</title>" }),
        );
        if (savedMusicApp !== null)
          await context.addCookies([
            {
              name: "saved-music-app",
              value: savedMusicApp,
              url: origin,
              secure: true,
              httpOnly: true,
              sameSite: "Lax",
            },
          ]);
        const page = await context.newPage();
        await page.goto(`${origin}${at}`);
        const saved = async () =>
          (await context.cookies(origin)).find((cookie) => cookie.name === "saved-music-app")?.value ?? null;
        return { page, context, origin, savedMusicApp: saved };
      },
    );
    await Promise.all(
      servers.map(
        (server) =>
          new Promise((resolve) => {
            server.close(resolve);
          }),
      ),
    );
  },

  openLanding: async ({ newContext, site }, use) => {
    await use(
      async ({
        script = true,
        screen,
        keyboard = false,
        reducedMotion = "no-preference",
        colorScheme = "light",
        failed = null,
        viewport: asked = PHONE,
        suggest = () => ({ rows: site.SUGGESTED_ROWS, delay: 0 }),
        held: release = null,
        answer = "bop",
        cookie = null,
        socket = null,
      } = {}) => {
        const viewport = screen?.viewport ?? asked;
        const context = await newContext({
          javaScriptEnabled: script,
          permissions: CLIPBOARD_ALLOWED,
          viewport,
          hasTouch: screen?.touch ?? false,
          reducedMotion,
          colorScheme,
        });
        await noOutsideAddress(context);
        if (keyboard) await installKeyboardStandIn(context);
        if (script) await installClock(context);
        const page = await context.newPage();
        const submits: Landing["submits"] = [];
        const posts: Landing["posts"] = [];
        const suggests: Landing["suggests"] = [];
        const problems: string[] = [];
        const loads: string[] = [];
        page.on("pageerror", (error) => problems.push(String(error)));
        await page.route(
          (url) => url.origin === new URL(LANDING).origin && url.pathname === "/",
          async (route) => {
            const url = route.request().url();
            loads.push(url);
            await route.fulfill(
              failed === null ? await site.renderLanding(url) : await site.renderPasteFailed(url, failed),
            );
          },
        );
        await page.route(`${site.PAGE}*`, async (route) => {
          const url = route.request().url();
          loads.push(url);
          await route.fulfill(await site.render(url, cookie, true, null));
        });
        const { promise: live, resolve: opened } = Promise.withResolvers<WebSocketRoute>();
        if (socket !== null) {
          await page.routeWebSocket(site.LIVE, (ws) => {
            socket(ws);
            opened(ws);
          });
        }
        await page.route(`${LANDING}api/v1/paste`, async (route) => {
          const url = new URLSearchParams(route.request().postData() ?? "").get("url");
          const by = route.request().resourceType() === "fetch" ? "script" : "form";
          submits.push(url);
          posts.push({ by, url });
          const answering = typeof answer === "function" ? answer(posts.length - 1) : answer;
          await release;
          if (answering === "fail-fetch" && by === "script") return route.abort();
          if (answering === "error page")
            return route.fulfill({ status: 502, contentType: "text/html", body: "<title>502 Bad Gateway</title>" });
          // The page may have dropped the post meanwhile: its give-up and Back abort it.
          if (answering === "refused" || answering === "refused, can be tried again") {
            return route
              .fulfill(
                await site.renderRefused(
                  by === "script",
                  route.request().url(),
                  url ?? "",
                  answering === "refused" ? "unknown site" : "music app not answering",
                ),
              )
              .catch(() => {});
          }
          // Chromium fails a form's navigation that a route answers with a redirect, so a form post gets
          // the page the Worker's 303 leads to, at the post's address.
          await route
            .fulfill(by === "script" ? await site.renderPasted() : await site.render(site.ARRIVAL, cookie, true, null))
            .catch(() => {});
        });
        await page.route(`${LANDING}api/v1/suggestion-rows`, async (route) => {
          const words = new URLSearchParams(route.request().postData() ?? "").get("q");
          suggests.push(words);
          const { rows, delay } = suggest(words ?? "");
          await (typeof delay === "number" ? wait(delay) : delay);
          // The page may have aborted the call meanwhile.
          await route.fulfill(await site.renderSuggestions(words ?? "", rows)).catch(() => {});
        });
        await page.goto(LANDING);
        if (script) await stopClock(page);
        return { page, context, submits, posts, suggests, problems, loads, live };
      },
    );
  },
});

/** An answer the check holds back: it goes out once `release()` is called. */
export function held() {
  const { promise: until, resolve: release } = Promise.withResolvers<void>();
  return { until, release };
}

/** Keeps the landing page where it is once its bop landed: a navigation answered with 204 commits nothing. Resolves `until` at the navigation. */
export async function holdTheBopPageBack(page: Page, bopPage: string) {
  const left = held();
  await page.route(`${bopPage}*`, async (route) => {
    left.release();
    await route.fulfill({ status: 204 });
  });
  return left;
}

// Where its script runs, the landing page's clock stands still from the start. In real time, keys
// typed on a busy runner can come further apart than the pause that sends a suggestion call, and a
// check that counts the calls then fails for it.

/** Types on like a person: a key every 60 ms of the page's clock, quicker than the pause that sends a call. */
export async function keys(page: Page, text: string) {
  for (const key of text) {
    await page.keyboard.type(key);
    await page.clock.runFor(60);
  }
}

export async function type(page: Page, text: string) {
  await page.focus("#url");
  await keys(page, text);
}

/** The pause in typing that sends a suggestion call. */
export const pause = (page: Page) => page.clock.runFor(TIMES.suggestionsPause);

/**
 * For a check that nothing more is sent: the page's script runs on for `ms` of its clock, and a call
 * or a post it sent in that time has a moment of real time to be counted.
 */
export async function runOn(page: Page, ms: number) {
  await page.clock.runFor(ms);
  await page.waitForTimeout(200);
}

/** A real paste: the text goes through the clipboard and Ctrl+V into the focused paste box. */
export async function paste(page: Page, text: string) {
  await page.evaluate((value) => navigator.clipboard.writeText(value), text);
  await page.focus("#url");
  await page.keyboard.press("ControlOrMeta+V");
  // The paste box looks at a paste in a timeout of its own.
  await page.clock.runFor(1);
}

const ROWS = ".suggest:not([hidden]) [role=option]";
export const rowsShow = (page: Page) => expect(page.locator(ROWS).first()).toBeVisible();

/** Types, pauses, and waits for the suggestions for that text to show. */
export async function typeUntilSuggested(page: Page, text: string) {
  await type(page, text);
  await pause(page);
  await expect(page.locator(`.suggest[data-words="${text}"]`)).toBeVisible();
}

export const shownRows = (page: Page) =>
  page
    .locator(ROWS)
    .evaluateAll((all) =>
      all.map((row) => ({ link: row.dataset.link, on: row.getAttribute("aria-selected") === "true" })),
    );
export const highlighted = async (page: Page) => (await shownRows(page)).findIndex((row) => row.on);
/** The row of a link that didn't come by paste: what it says, the text it holds, and whether it is highlighted. */
export const linkRows = (page: Page) =>
  page.locator(ROWS).evaluateAll((all) =>
    all.map((row) => ({
      says: row.querySelector(".song-title")!.textContent,
      text: row.querySelector(".song-artist")!.textContent,
      on: row.getAttribute("aria-selected") === "true",
    })),
  );

/** The note the panel shows, "" when none shows, and what a screen reader is told. */
export const shownNote = (page: Page) =>
  page.evaluate(() => document.querySelector(".suggest:not([hidden]) .note:not([hidden])")?.textContent ?? "");
export const toldNote = (page: Page) =>
  page.evaluate(() => document.querySelector("form.convert .suggest-status[role=status]")?.textContent ?? null);

export const FINDING = "Finding songs";
export const NO_SONG = "No song found. Try other words, or paste a link.";
export const SPOTIFY_LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
export const BOP_BUTTON = "form.convert button[type=submit]";
