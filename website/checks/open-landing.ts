import { setTimeout as wait } from "node:timers/promises";
import type { BrowserContext, Page, WebSocketRoute } from "@playwright/test";
import type { SuggestRefusal } from "@boppin/paste";
import { CLIPBOARD_ALLOWED } from "./clipboard";
import { installClock, stopClock } from "./clock";
import { installKeyboardStandIn } from "./keyboard";
import { PHONE, type Screen, type Viewport } from "./screens";
import { noOutsideAddress, pageErrors, routeSocket, type Opener, type Site } from "./serving";

type PasteAnswering = "bop" | "refused" | "refused, can be tried again" | "fail-fetch" | "error page";

/** A number for `delay` is in milliseconds. */
type Suggested = { readonly rows: Site["SUGGESTED_ROWS"] | SuggestRefusal; readonly delay: number | Promise<unknown> };

export interface LandingOptions {
  readonly script?: boolean;
  readonly screen?: Screen;
  readonly keyboard?: boolean;
  readonly reducedMotion?: "reduce" | "no-preference";
  readonly colorScheme?: "light" | "dark";
  readonly failed?: string | null;
  readonly viewport?: Viewport;
  readonly suggest?: (words: string) => Suggested;
  readonly held?: Promise<unknown> | null;
  readonly answer?: PasteAnswering | ((post: number) => PasteAnswering);
  readonly cookie?: string | null;
  readonly socket?: ((ws: WebSocketRoute) => void) | null;
}

interface Post {
  readonly by: "script" | "form";
  readonly url: string | null;
}

export interface Landing {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly submits: ReadonlyArray<string | null>;
  readonly posts: readonly Post[];
  readonly suggests: ReadonlyArray<string | null>;
  readonly problems: readonly string[];
  readonly loads: readonly string[];
  readonly live: Promise<WebSocketRoute>;
}

export const LANDING = "https://boppin.test/";

async function servePages(
  page: Page,
  site: Site,
  { failed = null, cookie = null }: LandingOptions,
): Promise<Landing["loads"]> {
  const loads: string[] = [];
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
  return loads;
}

async function servePaste(
  page: Page,
  site: Site,
  options: LandingOptions,
): Promise<Pick<Landing, "submits" | "posts">> {
  const submits: (string | null)[] = [];
  const posts: Post[] = [];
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
    // Chromium fails a form's navigation that a route answers with a redirect, so a form post gets the bop page itself.
    await route
      .fulfill(by === "script" ? await site.renderPasted() : await site.render(site.ARRIVAL, cookie, true, null))
      .catch(() => {});
  });
  return { submits, posts };
}

async function serveSuggestions(page: Page, site: Site, options: LandingOptions): Promise<Landing["suggests"]> {
  const suggests: (string | null)[] = [];
  const { suggest = () => ({ rows: site.SUGGESTED_ROWS, delay: 0 }) } = options;
  await page.route(`${LANDING}api/v1/suggestion-rows`, async (route) => {
    const words = new URLSearchParams(route.request().postData() ?? "").get("q");
    suggests.push(words);
    const { rows, delay } = suggest(words ?? "");
    await (typeof delay === "number" ? wait(delay) : delay);
    // The page may have aborted the call meanwhile.
    await route.fulfill(await site.renderSuggestions(words ?? "", rows)).catch(() => {});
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
  const { submits, posts } = await servePaste(page, site, options);
  const suggests = await serveSuggestions(page, site, options);
  await page.goto(LANDING);
  if (script) await stopClock(page);
  return { page, context, submits, posts, suggests, problems, loads, live };
}
