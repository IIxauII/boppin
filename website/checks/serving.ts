import { readFileSync } from "node:fs";
import type { BrowserContext, BrowserContextOptions, Page, WebSocketRoute } from "@playwright/test";
import type * as render from "./render";

export type Site = Readonly<typeof render>;

// A clicked music app button opens its music app in a new tab, and Auto-open goes to one: no check may reach a real one.
export const noOutsideAddress = (context: BrowserContext) =>
  context.route(
    (url) => url.hostname !== "boppin.test",
    (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>A music app</title>" }),
  );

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

/** What the page's script throws, added to as it is thrown. */
export function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error: Readonly<Error>) => errors.push(Error.prototype.toString.call(error)));
  return errors;
}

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

/** What each opener in open-….ts opens its pages with: browser contexts closed after the check, and the pages as rendered. */
export interface Opener {
  readonly newContext: (options: BrowserContextOptions) => Promise<BrowserContext>;
  readonly site: Site;
}

/**
 * Stands in for the Bop's object: `play` plays it on the socket the page opens at `address`, and `live` resolves with
 * that socket. With null the socket is unrouted, so it fails to open.
 */
export async function routeSocket(page: Page, address: string, play: ((ws: WebSocketRoute) => void) | null) {
  const { promise: live, resolve: opened } = Promise.withResolvers<WebSocketRoute>();
  if (play !== null) {
    await page.routeWebSocket(address, (ws) => {
      play(ws);
      opened(ws);
    });
  }
  return { live };
}
