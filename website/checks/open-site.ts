import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { BrowserContext, Cookie, Page } from "@playwright/test";
import type { StoreListing } from "../src/contact";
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
}

export interface SitePages {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly origin: string;
  readonly savedMusicApp: () => Promise<string | null>;
}

// A server and not a route: Chromium fails a navigation that a route answers with a redirect, and a pick is one.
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
    const headers = Object.fromEntries(
      (["cookie", "user-agent", "accept-language"] as const).flatMap((name) =>
        request.headers[name] === undefined ? [] : [[name, request.headers[name]]],
      ),
    );
    const answer = await pages[pathname]?.(url, headers);
    if (answer !== undefined) response.writeHead(answer.status, answer.headers).end(answer.body);
    else if (pathname.startsWith("/built/"))
      response
        .writeHead(200, { "Content-Type": "text/javascript" })
        .end(readFileSync(new URL(`../public${pathname}`, import.meta.url)));
    else if (pathname in PUBLIC_FILES)
      response
        .writeHead(200, { "Content-Type": PUBLIC_FILES[pathname]! })
        .end(readFileSync(new URL(`../public${pathname}`, import.meta.url)));
    else response.writeHead(404).end();
  };
  const server = createServer((request, response) => void serve(request, response));
  await new Promise<void>((resolve) => {
    // Chromium keeps a Secure cookie from http://localhost, so its own cookie jar holds the Saved music app.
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
