import type { BrowserContext, Page, WebSocketRoute } from "@playwright/test";
import type { LiveLink } from "@boppin/bop";
import type * as render from "./render";
import { PHONE, type Viewport } from "./screens";
import { noOutsideAddress, pageErrors, routeSocket, type Opener, type Site } from "./serving";

export interface BopPageOptions {
  readonly query?: string;
  readonly cookie?: string | null;
  readonly looking?: boolean;
  readonly country?: string | null;
  readonly script?: boolean;
  readonly everyMusicAppASearch?: boolean;
  readonly song?: render.Song;
  readonly viewport?: Viewport;
  readonly reducedMotion?: "reduce" | "no-preference";
  readonly colorScheme?: "light" | "dark";
  readonly permissions?: readonly string[];
  /** `null` leaves the socket unrouted, so it fails to open. */
  readonly socket?: ((ws: WebSocketRoute) => void) | null;
  readonly links?: readonly LiveLink[];
  readonly linksHeld?: Promise<unknown>;
  readonly beforeLoad?: (context: BrowserContext) => Promise<unknown>;
}

export interface BopPage {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly problems: readonly string[];
  readonly seen: { readonly sockets: number; readonly linkFetches: number; readonly closedByPage: boolean };
  readonly live: Promise<WebSocketRoute>;
}

async function serveBopPage(page: Page, site: Site, options: BopPageOptions, onLinkFetch: () => void) {
  const { cookie = null, looking = true, country = null, everyMusicAppASearch = false, song = {} } = options;
  await page.route(`${site.PAGE}*`, async (route) =>
    route.fulfill(await site.render(route.request().url(), cookie, looking, country, everyMusicAppASearch, song)),
  );
  await page.route(site.READ, async (route) => {
    onLinkFetch();
    await options.linksHeld;
    await route.fulfill({ status: 200, contentType: "application/json", body: site.readOfBop(options.links ?? []) });
  });
}

export async function openBopPage({ newContext, site }: Opener, options: BopPageOptions = {}): Promise<BopPage> {
  const { script = true, viewport = PHONE, reducedMotion = "no-preference", colorScheme = "light" } = options;
  const { permissions = [], socket, query = "" } = options;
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
  const seen = { sockets: 0, linkFetches: 0, closedByPage: false };
  const problems = pageErrors(page);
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
  await page.goto(`${site.PAGE}${query}`);
  return { page, context, problems, seen, live };
}
