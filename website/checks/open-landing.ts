import { setTimeout as wait } from "node:timers/promises";
import type { BrowserContext, Page, Request, WebSocketRoute } from "@playwright/test";
import { BOPS_ENDPOINT, SUGGESTIONS_ENDPOINT } from "../src/rules/endpoints";
import { CLIPBOARD_ALLOWED } from "./clipboard";
import { installClock, stopClock } from "./clock";
import { installKeyboardStandIn } from "./keyboard";
import { PHONE, type Screen, type Viewport } from "./screens";
import { noOutsideAddress, pageErrors, routeSocket, type Opener, type Site } from "./serving";

type PasteAnswering = "bop" | "refused" | "refused, can be tried again" | "no answer" | "unreadable";

type SongSearchRefusal = "visitor limit" | "song search down" | "unreadable";
/** A number for `delay` is in milliseconds. */
type Suggested = {
  readonly rows: Site["SUGGESTED_ROWS"] | SongSearchRefusal;
  readonly delay: number | Promise<unknown>;
};

export interface LandingOptions {
  readonly script?: boolean;
  readonly screen?: Screen;
  readonly keyboard?: boolean;
  readonly reducedMotion?: "reduce" | "no-preference";
  readonly colorScheme?: "light" | "dark";
  readonly viewport?: Viewport;
  readonly suggest?: (words: string) => Suggested;
  readonly held?: Promise<unknown> | null;
  readonly answer?: PasteAnswering | ((post: number) => PasteAnswering);
  readonly cookie?: string | null;
  readonly socket?: ((ws: WebSocketRoute) => void) | null;
}

export interface Landing {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly submits: ReadonlyArray<string | null>;
  readonly suggests: ReadonlyArray<string | null>;
  readonly problems: readonly string[];
  readonly loads: readonly string[];
  readonly live: Promise<WebSocketRoute>;
}

export const LANDING = "https://boppin.test/";

async function servePages(page: Page, site: Site, { cookie = null }: LandingOptions): Promise<Landing["loads"]> {
  const loads: string[] = [];
  await page.route(
    (url) => url.origin === new URL(LANDING).origin && url.pathname === "/",
    async (route) => {
      const url = route.request().url();
      loads.push(url);
      await route.fulfill(await site.renderLanding(url));
    },
  );
  await page.route(`${site.PAGE}*`, async (route) => {
    const url = route.request().url();
    loads.push(url);
    await route.fulfill(await site.render(url, cookie, true, null));
  });
  return loads;
}

export function postedText(request: Request): string | null {
  const sent: unknown = JSON.parse(request.postData() ?? "null");
  return typeof sent === "object" && sent !== null && "text" in sent && typeof sent.text === "string"
    ? sent.text
    : null;
}

const ANSWERS = {
  bop: (site) => site.renderPasted(),
  refused: (site) => site.renderRefused("unknown site"),
  "refused, can be tried again": (site) => site.renderRefused("music app not answering"),
  unreadable: (site) => site.renderUnreadable(),
} satisfies Record<Exclude<PasteAnswering, "no answer">, (site: Site) => ReturnType<Site["renderPasted"]>>;

async function servePaste(page: Page, site: Site, options: LandingOptions): Promise<Landing["submits"]> {
  const submits: (string | null)[] = [];
  const { answer = "bop", held: release = null } = options;
  await page.route(new URL(BOPS_ENDPOINT, LANDING).href, async (route) => {
    submits.push(postedText(route.request()));
    const answering = typeof answer === "function" ? answer(submits.length - 1) : answer;
    await release;
    if (answering === "no answer") return route.abort();
    // The page may have dropped the post meanwhile: its give-up and Back abort it.
    await route.fulfill(await ANSWERS[answering](site)).catch(() => {});
  });
  return submits;
}

async function serveSuggestions(page: Page, site: Site, options: LandingOptions): Promise<Landing["suggests"]> {
  const suggests: (string | null)[] = [];
  const { suggest = () => ({ rows: site.SUGGESTED_ROWS, delay: 0 }) } = options;
  const answer = (words: string, rows: Suggested["rows"]) => {
    if (rows === "unreadable") return site.renderUnreadable();
    return typeof rows === "string" ? site.renderRefused(rows) : site.renderSuggestions(words, rows);
  };
  await page.route(new URL(SUGGESTIONS_ENDPOINT, LANDING).href, async (route) => {
    const words = postedText(route.request());
    suggests.push(words);
    const { rows, delay } = suggest(words ?? "");
    await (typeof delay === "number" ? wait(delay) : delay);
    // The page may have aborted the call meanwhile.
    await route.fulfill(await answer(words ?? "", rows)).catch(() => {});
  });
  return suggests;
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
  const problems = pageErrors(page);
  const loads = await servePages(page, site, options);
  const { live } = await routeSocket(page, site.LIVE, options.socket ?? null);
  const submits = await servePaste(page, site, options);
  const suggests = await serveSuggestions(page, site, options);
  await page.goto(LANDING);
  if (script) await stopClock(page);
  return { page, context, submits, suggests, problems, loads, live };
}
