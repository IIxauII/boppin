import { readFileSync } from "node:fs";
import type { BrowserContext, BrowserContextOptions, Page, Request, WebSocketRoute } from "@playwright/test";
import type * as render from "./render";

export type Site = Readonly<typeof render>;

export const noOutsideAddress = (context: BrowserContext) =>
  context.route(
    (url) => url.hostname !== "boppin.test",
    (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>A music app</title>" }),
  );

export async function serveCover(
  page: Pick<Page, "route">,
  url: string,
  fails: (tryNumber: number) => boolean = () => false,
  heldUntil: (request: Request) => Promise<unknown> = () => Promise.resolve(),
): Promise<{ tries: number; at: number[] }> {
  const served = { tries: 0, at: [] as number[] };
  const picture = readFileSync(new URL("../public/apple-touch-icon.png", import.meta.url));
  await page.route(url, async (route) => {
    const tryNumber = (served.tries += 1);
    await heldUntil(route.request());
    served.at.push(Date.now());
    await (fails(tryNumber)
      ? route.fulfill({ status: 503 })
      : route.fulfill({ status: 200, contentType: "image/png", body: picture }));
  });
  return served;
}

export function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error: Readonly<Error>) => errors.push(Error.prototype.toString.call(error)));
  return errors;
}

export function held() {
  const { promise: until, resolve: release } = Promise.withResolvers<void>();
  return { until, release };
}

/** A navigation answered with 204 commits nothing, so the landing page stays. */
export async function holdTheBopPageBack(page: Page, bopPage: string) {
  const left = held();
  await page.route(`${bopPage}*`, async (route) => {
    left.release();
    await route.fulfill({ status: 204 });
  });
  return left;
}

export interface Opener {
  readonly newContext: (options: BrowserContextOptions) => Promise<BrowserContext>;
  readonly site: Site;
}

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
