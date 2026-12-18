import type { BrowserContext, Page, WebSocketRoute } from "@playwright/test";
import type { LiveLink } from "@boppin/bop";
import type * as render from "./render";
import { PHONE, type Viewport } from "./screens";
import { noOutsideAddress, routeSocket, type Opener, type Site } from "./serving";

export interface BopPageOptions {
  readonly cookie?: string | null;
  readonly looking?: boolean;
  readonly country?: string | null;
  readonly script?: boolean;
  /** Renders a search link for every Catalog music app. */
  readonly everyMusicAppASearch?: boolean;
  /** Another title, artist or album. */
  readonly song?: render.Song;
  readonly viewport?: Viewport;
  readonly reducedMotion?: "reduce" | "no-preference";
  readonly colorScheme?: "light" | "dark";
  readonly permissions?: readonly string[];
  /** Plays the Bop's object once the page opens its socket; `null` leaves the socket unrouted, so it fails to open. */
  readonly socket?: ((ws: WebSocketRoute) => void) | null;
  /** The links the links endpoint answers. */
  readonly links?: readonly LiveLink[];
  /** That answer comes only once this resolves. */
  readonly linksHeld?: Promise<unknown>;
  /** Runs before the page loads. */
  readonly beforeLoad?: (context: BrowserContext) => Promise<unknown>;
}

export interface BopPage {
  readonly page: Page;
  readonly context: BrowserContext;
  /** The page's errors, thrown or logged. */
  readonly problems: readonly string[];
  readonly seen: { readonly sockets: number; readonly linkFetches: number; readonly closedByPage: boolean };
  /** The page's socket, once it opens one: the check plays the Bop's object on it. */
  readonly live: Promise<WebSocketRoute>;
}

/** The page at its address, and its links endpoint's answer, as the options ask for them. */
async function serveBopPage(page: Page, site: Site, options: BopPageOptions, onLinkFetch: () => void) {
  const { cookie = null, looking = true, country = null, everyMusicAppASearch = false, song = {} } = options;
  await page.route(`${site.PAGE}*`, async (route) =>
    route.fulfill(await site.render(route.request().url(), cookie, looking, country, everyMusicAppASearch, song)),
  );
  await page.route(site.LINKS, async (route) => {
    onLinkFetch();
    await options.linksHeld;
    await route.fulfill({ status: 200, contentType: "application/json", body: site.wire.links(options.links ?? []) });
  });
}

export async function openBopPage({ newContext, site }: Opener, options: BopPageOptions = {}): Promise<BopPage> {
  const { script = true, viewport = PHONE, reducedMotion = "no-preference", colorScheme = "light" } = options;
  const { permissions = [], socket } = options;
  const context = await newContext({
    reducedMotion,
    colorScheme,
    permissions: [...permissions],
    javaScriptEnabled: script,
    viewport,
  });
  await noOutsideAddress(context);
  await options.beforeLoad?.(context);
  const page = await context.newPage();
  const problems: string[] = [];
  const seen = { sockets: 0, linkFetches: 0, closedByPage: false };
  page.on("pageerror", (error: Readonly<Error>) => problems.push(`${error.name}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  await serveBopPage(page, site, options, () => {
    seen.linkFetches++;
  });
  const play = (ws: WebSocketRoute) => {
    seen.sockets++;
    ws.onClose(() => {
      seen.closedByPage = true;
    });
    socket?.(ws);
  };
  const { live } = await routeSocket(page, site.LIVE, socket === null ? null : play);
  await page.goto(site.PAGE);
  return { page, context, problems, seen, live };
}
