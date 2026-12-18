import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { BrowserContext, Cookie, Page } from "@playwright/test";
import type { StoreListing } from "../src/contact";
import { PHONE, type Viewport } from "./screens";
import type { Opener, Site } from "./serving";

/** The files of public/ that openSite's server serves, by their path, with their content type. */
const PUBLIC_FILES: Record<string, string> = { "/apple-touch-icon.png": "image/png" };

export interface SiteOptions {
  /** The Saved music app the browser has before the first page. */
  readonly savedMusicApp?: string | null;
  readonly script?: boolean;
  readonly viewport?: Viewport;
  /** The path of the first page opened. */
  readonly at?: string;
  /** The browser's user agent, which the server hands on to the page as the Worker does: Playwright's Chromium's when left out. */
  readonly userAgent?: string;
  /** The browser's language, which it asks for in `Accept-Language`: Playwright's when left out. */
  readonly locale?: string;
  readonly colorScheme?: "light" | "dark";
  /** The store listings Settings shows: today's when left out. */
  readonly storeListings?: readonly StoreListing[];
}

export interface SitePages {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly origin: string;
  /** The browser's Saved music app now, from its cookie: null when it has none. */
  readonly savedMusicApp: () => Promise<string | null>;
}

// The landing page, Settings and /change, served as the Worker answers them by a server of the check's own on
// localhost: Chromium fails a navigation that a route answers with a redirect, and a pick is one. Chromium keeps a
// Secure cookie from http://localhost, so the browser's own cookie jar holds the Saved music app.
export async function startSite(site: Site, storeListings?: readonly StoreListing[]): Promise<Server> {
  const pages: Record<
    string,
    (url: string, headers: Readonly<Record<string, string>>) => Promise<Awaited<ReturnType<Site["renderSettings"]>>>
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
  await new Promise<void>((resolve) => {
    server.listen(0, "localhost", resolve);
  });
  return server;
}

export async function openSite(
  newContext: Opener["newContext"],
  server: Server,
  options: SiteOptions,
): Promise<SitePages> {
  const { savedMusicApp = null, script = true, viewport = PHONE, at = "/settings", colorScheme = "light" } = options;
  const { userAgent, locale } = options;
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("the server listens on no port");
  const origin = `http://localhost:${address.port}`;
  const context = await newContext({
    javaScriptEnabled: script,
    viewport,
    colorScheme,
    ...(userAgent === undefined ? {} : { userAgent }),
    ...(locale === undefined ? {} : { locale }),
  });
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
  return { page, context, origin, savedMusicApp: saved };
}
