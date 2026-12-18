// The website's tests run no browser, so the checks are the only place the bop page's and the
// landing page's scripts run before a deploy. Playwright routes stand in for the socket,
// the links endpoint, the paste and suggest endpoints, and every address outside the site.
// The checks import from here what more than one subject of them uses.
import { mkdtempSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { expect, test as base, type Browser, type BrowserContext, type TestType } from "@playwright/test";
import { openBopPage, type BopPage, type BopPageOptions } from "./open-bop-page";
import { openLanding, type Landing, type LandingOptions } from "./open-landing";
import { openSite, startSite, type SiteOptions, type SitePages } from "./open-site";
import type { Opener, Site } from "./serving";

export { expect };
export { APPLE_BUTTON, COPY_LINK, SHARE, appleState, appleTurnsReal, shareSheet } from "./bop-page-parts";
export { CLIPBOARD_ALLOWED, clipboard } from "./clipboard";
export * from "./clock";
export * from "./drawn";
export { KEYBOARD, lowerKeyboard, raiseKeyboard } from "./keyboard";
export { LANDING } from "./open-landing";
export * from "./paste-box";
export * from "./screens";
export { held, holdTheBopPageBack, serveCover, type Site } from "./serving";

declare global {
  interface Window {
    changedOutsideApple: string[];
    heldFade: Promise<{ fades: number; go: number; find: number }>;
    fades: Animation[];
    shared?: ShareData | undefined;
    realClipboard: Clipboard;
    pointerAt?: string;
  }
}

type Fixtures = {
  readonly newContext: Opener["newContext"];
  readonly openBopPage: (options?: BopPageOptions) => Promise<BopPage>;
  readonly openLanding: (options?: LandingOptions) => Promise<Landing>;
  readonly openSite: (options?: SiteOptions) => Promise<SitePages>;
};

type WorkerFixtures = { readonly site: Site };

// Typed by what the checks take, which leaves out Playwright's own fixtures: its options among them are no readonly types.
export const test: TestType<Fixtures, WorkerFixtures> = base.extend<Fixtures, WorkerFixtures>({
  site: [
    async ({}: object, use) => {
      // src/ imports without file extensions, the way the Worker bundler wants, which Node can't load.
      // keepNames as the Worker's bundler has it, since a page script inlines the source of a function.
      // Playwright's own loader would rewrite that source: playwright.config.ts keeps it off this file, by its name.
      const bundleDir = mkdtempSync(join(tmpdir(), "page-checks-"));
      const bundle = join(bundleDir, "render.mjs");
      await build({
        entryPoints: [fileURLToPath(new URL("./render.ts", import.meta.url))],
        bundle: true,
        format: "esm",
        platform: "node",
        keepNames: true,
        outfile: bundle,
        logLevel: "warning",
      });
      // oxlint-disable-next-line typescript/no-unsafe-assignment -- The bundle is ./render.ts, built just above.
      const site: Site = await import(pathToFileURL(bundle).href);
      rmSync(bundleDir, { recursive: true });
      await use(site);
    },
    { scope: "worker" },
  ],

  // Playwright closes only the context of its own `page` after a check, and a check here may open two.
  newContext: async ({ browser }: { readonly browser: Browser }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (options) => {
      const context = await browser.newContext(options);
      contexts.push(context);
      return context;
    });
    // The pages first: a context closed while a page is still on its way somewhere takes five seconds over its trace.
    await Promise.all(contexts.flatMap((context) => context.pages()).map((page) => page.close()));
    await Promise.all(contexts.map((context) => context.close()));
  },

  openBopPage: async ({ newContext, site }: Opener, use) => {
    await use((options) => openBopPage({ newContext, site }, options));
  },

  openLanding: async ({ newContext, site }: Opener, use) => {
    await use((options) => openLanding({ newContext, site }, options));
  },

  openSite: async ({ newContext, site }: Opener, use) => {
    const servers: Server[] = [];
    await use(async (options: SiteOptions = {}) => {
      const server = await startSite(site, options.storeListings);
      servers.push(server);
      return openSite(newContext, server, options);
    });
    await Promise.all(
      servers.map(
        (server) =>
          new Promise((resolve) => {
            server.close(resolve);
          }),
      ),
    );
  },
});
