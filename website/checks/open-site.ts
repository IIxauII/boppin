import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { BrowserContext, Cookie, Page } from "@playwright/test";
import type { StoreListing } from "../src/rules/contact";
import { BOPS_ENDPOINT } from "../src/rules/endpoints";
import { CLIPBOARD_ALLOWED } from "./clipboard";
import { PHONE, type Viewport } from "./screens";
import type { Opener, Site } from "./serving";

const PUBLIC_FILES: Record<string, string> = { "/apple-touch-icon.png": "image/png" };

export interface SiteOptions {
  readonly savedMusicApp?: string | null;
  readonly script?: boolean;
  readonly viewport?: Viewport;
  readonly at?: string;
  readonly userAgent?: string;
  readonly locale?: string;
  readonly colorScheme?: "light" | "dark";
  readonly storeListings?: readonly StoreListing[];
  /** Playwright turns the browser's cache off once anything is routed, so nothing is, addresses outside included. */
  readonly keepsPages?: boolean;
}

export interface SiteServer {
  readonly server: Server;
  /** Everything that reached the server but the public files, such as "GET /settings". */
  readonly asked: readonly string[];
}

export interface SitePages {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly origin: string;
  readonly asked: SiteServer["asked"];
  readonly savedMusicApp: () => Promise<string | null>;
}

// A server and not a route: Chromium fails a navigation that a route answers with a redirect, and a pick is one.
export async function startSite(site: Site, storeListings?: readonly StoreListing[]): Promise<SiteServer> {
  const asked: string[] = [];
  const pages: Record<
    string,
    (url: string, headers: Readonly<Record<string, string>>) => Promise<Awaited<ReturnType<Site["renderSettings"]>>>
  > = {
    "/": (url, headers) => site.renderLanding(url, headers),
    "/settings": (url, headers) => site.renderSettings(url, headers, storeListings),
    "/privacy": (url, headers) => site.renderPrivacy(url, headers),
    "/support": (url, headers) => site.renderSupport(url, headers),
    "/change": (url, headers) => site.renderChange(url, headers.cookie ?? null),
    [new URL(site.PAGE).pathname]: (url, headers) => site.render(url, headers.cookie ?? null, false, null),
    [BOPS_ENDPOINT]: () => site.renderPasted(),
  };
  const serve = async (request: IncomingMessage, response: ServerResponse) => {
    const url = `http://${request.headers.host}${request.url}`;
    const { pathname } = new URL(url);
    if (!(pathname in PUBLIC_FILES)) asked.push(`${request.method} ${request.url}`);
    const headers = Object.fromEntries(
      (["accept", "accept-language", "cookie", "user-agent"] as const).flatMap((name) =>
        request.headers[name] === undefined ? [] : [[name, request.headers[name]]],
      ),
    );
    if (pathname in PUBLIC_FILES) {
      response
        .writeHead(200, { "Content-Type": PUBLIC_FILES[pathname]! })
        .end(readFileSync(new URL(`../public${pathname}`, import.meta.url)));
      return;
    }
    const answer = await (pages[pathname] ?? site.renderPageMissing)(url, headers);
    response.writeHead(answer.status, answer.headers).end(answer.body);
  };
  const server = createServer((request, response) => void serve(request, response));
  await new Promise<void>((resolve) => {
    // Chromium keeps a Secure cookie from http://localhost, so its own cookie jar holds the Saved music app.
    server.listen(0, "localhost", resolve);
  });
  return { server, asked };
}

export async function openSite(
  newContext: Opener["newContext"],
  { server, asked }: SiteServer,
  options: SiteOptions,
): Promise<SitePages> {
  const { savedMusicApp = null, script = true, viewport = PHONE, at = "/settings", colorScheme = "light" } = options;
  const { userAgent, locale, keepsPages = false } = options;
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("the server listens on no port");
  const origin = `http://localhost:${address.port}`;
  const context = await newContext({
    javaScriptEnabled: script,
    viewport,
    colorScheme,
    permissions: CLIPBOARD_ALLOWED,
    ...(userAgent === undefined ? {} : { userAgent }),
    ...(locale === undefined ? {} : { locale }),
  });
  if (!keepsPages)
    await context.route(
      (url) => url.origin !== origin,
      (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>Elsewhere</title>" }),
    );
  if (savedMusicApp !== null)
    await context.addCookies([
      { name: "saved-music-app", value: savedMusicApp, url: origin, secure: true, httpOnly: true, sameSite: "Lax" },
    ]);
  const page = await context.newPage();
  await page.goto(`${origin}${at}`);
  const saved = async () =>
    (await context.cookies(origin)).find((cookie: Readonly<Cookie>) => cookie.name === "saved-music-app")?.value ??
    null;
  return { page, context, origin, asked, savedMusicApp: saved };
}
