import type { Page } from "@playwright/test";
import { extensionFile, IN_THE_SAVED_MUSIC_APP, SONG } from "./open-music-app-page";
import { expect, test } from "./pages";
import type { Opener } from "./serving";

const EVERY_WEBSITE = "*://*/*";

interface Safari {
  allowed: string[];
  catches: boolean;
  readonly kept: Record<string, unknown>;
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
      const told = [], added = [], removed = [], hands = [], kept = {};
      const listenersIn = (list) => ({ addListener: (listener) => list.push(listener) });
      window.safari = {
        allowed: ${JSON.stringify(allowed)},
        catches: true,
        kept,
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
            const { catches } = safari;
            return "address" in message ? { goTo: "${IN_THE_SAVED_MUSIC_APP}", catches } : { catches };
          },
        },
        storage: { local: { set: async (values) => void Object.assign(kept, values) } },
        permissions: {
          contains: async ({ origins }) =>
            origins.every((origin) => safari.allowed.some((site) => site === "${EVERY_WEBSITE}" || site === origin)),
          getAll: async () => ({ permissions: ["nativeMessaging", "storage"], origins: [...safari.allowed] }),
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
    goTo: IN_THE_SAVED_MUSIC_APP,
    catches: true,
  });
  expect(await told(page)).toContainEqual({ address: SONG });
});

test("the extension keeps whether links are caught, as the boppin app last answered", async ({ newContext }) => {
  const page = await startBackground(newContext, [EVERY_WEBSITE]);
  const kept = () => page.evaluate(() => window.safari.kept);
  await expect.poll(kept).toEqual({ catches: true });
  for (const catches of [false, true]) {
    await page.evaluate((now) => {
      window.safari.catches = now;
      return window.safari.hands({ asks: "catches" });
    }, catches);
    expect(await kept()).toEqual({ catches });
  }
});
