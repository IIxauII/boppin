import { setTimeout as wait } from "node:timers/promises";
import type { BrowserContext, Page, WebSocketRoute } from "@playwright/test";
import type { SuggestRefusal } from "@boppin/paste";
import { CLIPBOARD_ALLOWED } from "./clipboard";
import { installClock, stopClock } from "./clock";
import { installKeyboardStandIn } from "./keyboard";
import { PHONE, type Screen, type Viewport } from "./screens";
import { noOutsideAddress, routeSocket, type Opener, type Site } from "./serving";

type PasteAnswering = "bop" | "refused" | "refused, can be tried again" | "fail-fetch" | "error page";

/** `delay` is how long the answer takes: milliseconds, or until a promise of the check's resolves. */
type Suggested = { rows: Site["SUGGESTED_ROWS"] | SuggestRefusal; delay: number | Promise<unknown> };

export interface LandingOptions {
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

export interface Landing {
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

type Seen = Pick<Landing, "submits" | "posts" | "suggests" | "loads">;

/** The landing page and the bop page a paste leads to. */
async function servePages(page: Page, site: Site, { failed = null, cookie = null }: LandingOptions, { loads }: Seen) {
  await page.route(
    (url) => url.origin === new URL(LANDING).origin && url.pathname === "/",
    async (route) => {
      const url = route.request().url();
      loads.push(url);
      await route.fulfill(failed === null ? await site.renderLanding(url) : await site.renderPasteFailed(url, failed));
    },
  );
  await page.route(`${site.PAGE}*`, async (route) => {
    const url = route.request().url();
    loads.push(url);
    await route.fulfill(await site.render(url, cookie, true, null));
  });
}

async function servePaste(page: Page, site: Site, options: LandingOptions, { submits, posts }: Seen) {
  const { answer = "bop", held: release = null, cookie = null } = options;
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
}

async function serveSuggestions(page: Page, site: Site, options: LandingOptions, { suggests }: Seen) {
  const { suggest = () => ({ rows: site.SUGGESTED_ROWS, delay: 0 }) } = options;
  await page.route(`${LANDING}api/v1/suggestion-rows`, async (route) => {
    const words = new URLSearchParams(route.request().postData() ?? "").get("q");
    suggests.push(words);
    const { rows, delay } = suggest(words ?? "");
    await (typeof delay === "number" ? wait(delay) : delay);
    // The page may have aborted the call meanwhile.
    await route.fulfill(await site.renderSuggestions(words ?? "", rows)).catch(() => {});
  });
}

export async function openLanding({ newContext, site }: Opener, options: LandingOptions = {}): Promise<Landing> {
  const { script = true, screen, reducedMotion = "no-preference", colorScheme = "light" } = options;
  const context = await newContext({
    javaScriptEnabled: script,
    permissions: CLIPBOARD_ALLOWED,
    viewport: screen?.viewport ?? options.viewport ?? PHONE,
    hasTouch: screen?.touch ?? false,
    reducedMotion,
    colorScheme,
  });
  await noOutsideAddress(context);
  if (options.keyboard === true) await installKeyboardStandIn(context);
  if (script) await installClock(context);
  const page = await context.newPage();
  const problems: string[] = [];
  const seen: Seen = { submits: [], posts: [], suggests: [], loads: [] };
  page.on("pageerror", (error) => problems.push(String(error)));
  await servePages(page, site, options, seen);
  const { live } = await routeSocket(page, site.LIVE, options.socket ?? null);
  await servePaste(page, site, options, seen);
  await serveSuggestions(page, site, options, seen);
  await page.goto(LANDING);
  if (script) await stopClock(page);
  return { page, context, ...seen, problems, live };
}
