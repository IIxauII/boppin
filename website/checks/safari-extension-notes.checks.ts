import type { Page } from "@playwright/test";
import { extensionFile } from "./open-music-app-page";
import { expect, test } from "./pages";
import type { Opener } from "./serving";

const EVERY_WEBSITE = "*://*/*";
const SONG = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";

interface Safari {
  allowed: string[];
  readonly told: unknown[];
  readonly tells: (event: "added" | "removed") => void;
  readonly hands: (page: unknown) => Promise<unknown>;
}

declare global {
  interface Window {
    safari: Safari;
  }
}

/** `background.js` in a Safari that answers for its sites as WebKit does: only a site allowed whole counts as allowed. */
async function startBackground(newContext: Opener["newContext"], allowed: readonly string[]): Promise<Page> {
  const manifest = extensionFile("manifests/release/manifest.json");
  const page = await (await newContext({})).newPage();
  await page.goto("about:blank");
  await page.addScriptTag({
    content: `{
      let sent = 0;
      const told = [], added = [], removed = [], hands = [];
      const listenersIn = (list) => ({ addListener: (listener) => list.push(listener) });
      window.safari = {
        allowed: ${JSON.stringify(allowed)},
        told,
        tells: (event) => (event === "added" ? added : removed).forEach((listener) => listener()),
        hands: (page) => hands[0](page),
      };
      window.browser = {
        runtime: {
          getManifest: () => (${manifest}),
          onMessage: listenersIn(hands),
          sendNativeMessage: async (application, message) => {
            // The first is slow, as a native part that has to start is.
            sent += 1;
            await new Promise((done) => setTimeout(done, sent === 1 ? 50 : 0));
            told.push(message);
            return "address" in message ? { goTo: "https://www.deezer.com/track/14408104" } : {};
          },
        },
        permissions: {
          contains: async ({ origins }) =>
            origins.every((origin) => safari.allowed.some((site) => site === "${EVERY_WEBSITE}" || site === origin)),
          getAll: async () => ({ permissions: ["nativeMessaging"], origins: [...safari.allowed] }),
          onAdded: listenersIn(added),
          onRemoved: listenersIn(removed),
        },
      };
    }
    ${extensionFile("background.js")}`,
  });
  return page;
}

const told = (page: Page) => page.evaluate(() => window.safari.told);
const change = (page: Page, event: "added" | "removed", sites: readonly string[]) =>
  page.evaluate(
    ([happened, allowed]) => {
      window.safari.allowed = [...allowed];
      window.safari.tells(happened);
    },
    [event, sites] as const,
  );

test("started before a person allowed it any site, the extension says so to the boppin app", async ({ newContext }) => {
  const page = await startBackground(newContext, []);
  await expect.poll(() => told(page)).toEqual([{ sites: "none" }]);
});

test("each time a person allows it sites or takes them back, the extension says which it has, the newest last", async ({
  newContext,
}) => {
  const page = await startBackground(newContext, []);
  // One artist's own site is none the manifest names, as it has them all under one wildcard.
  await change(page, "added", ["https://c418.bandcamp.com/*"]);
  await expect.poll(() => told(page)).toEqual([{ sites: "none" }, { sites: "some" }]);
  await change(page, "added", [EVERY_WEBSITE]);
  await expect.poll(async () => (await told(page)).at(-1)).toEqual({ sites: "every" });
  await change(page, "removed", []);
  await expect.poll(async () => (await told(page)).at(-1)).toEqual({ sites: "none" });
  expect(await told(page)).toHaveLength(4);
});

test("a site allowed while the extension's first note is on its way is never overtaken by it", async ({
  newContext,
}) => {
  const page = await startBackground(newContext, []);
  await change(page, "added", [EVERY_WEBSITE]);
  await expect.poll(async () => (await told(page)).length).toBe(2);
  expect((await told(page)).at(-1)).toEqual({ sites: "every" });
});

test("sites allowed or taken back while the extension wasn't running are told at its next start", async ({
  newContext,
}) => {
  const page = await startBackground(newContext, [EVERY_WEBSITE]);
  await expect.poll(() => told(page)).toEqual([{ sites: "every" }]);
});

test("a covered page is still handed to the native part, and its answer handed back", async ({ newContext }) => {
  const page = await startBackground(newContext, [EVERY_WEBSITE]);
  expect(await page.evaluate((address) => window.safari.hands({ address }), SONG)).toEqual({
    goTo: "https://www.deezer.com/track/14408104",
  });
  expect(await told(page)).toContainEqual({ address: SONG });
});
