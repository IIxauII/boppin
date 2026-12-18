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

// The type leaves out Playwright's own fixtures, as the options among them are no readonly types.
export const test: TestType<Fixtures, WorkerFixtures> = base.extend<Fixtures, WorkerFixtures>({
  site: [
    async ({}: object, use) => {
      // Playwright's own loader would rewrite the functions a page script inlines, so playwright.config.ts keeps it off
      // this bundle, by its name.
      const bundleDir = mkdtempSync(join(tmpdir(), "page-checks-"));
      const bundle = join(bundleDir, "render.mjs");
      // src/ imports without file extensions, which Node can't load.
      await build({
        entryPoints: [fileURLToPath(new URL("./render.ts", import.meta.url))],
        bundle: true,
        format: "esm",
        platform: "node",
        // As the Worker's bundler has it, since a page script inlines the source of a function.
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

  // Playwright closes only the context of its own `page` after a check.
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
