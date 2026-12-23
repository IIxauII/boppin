import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { PHONE } from "./screens";
import type { Opener } from "./serving";

const EXTENSION = new URL("../../ios/SafariExtension/", import.meta.url);
export const extensionFile = (path: string) => readFileSync(new URL(path, EXTENSION), "utf8");

export const SONG = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
export const IN_THE_SAVED_MUSIC_APP = "https://www.deezer.com/track/14408104";
export const THE_COVER = "[popover]";

/** Strict like the music apps' own, so a cover that needs markup or inline styles fails here. */
const POLICY =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; require-trusted-types-for 'script'";
const A_MUSIC_APPS_PAGE = `<!doctype html><html lang="en"><head><title>A song</title>
<style>*{animation:none!important}div,button{opacity:.5!important;transform:scale(.5)!important}body{height:4000px;background:#1db954}</style></head>
<body><button id="play">Play</button><a href="/track/2WfaOiMkCvy7F5fcp2zZ8L">Another song</a><audio></audio>
<script>
window.heard = [];
window.shownAtFirst = getComputedStyle(document.body).visibility === "visible";
for (const type of ["touchstart", "touchend", "pointerdown", "mousedown", "click", "wheel", "keydown", "keyup"])
  window.addEventListener(type, () => heard.push(type), true);
</script></body></html>`;

export interface AskedOf {
  readonly address: string;
  readonly openedAt: number;
}

export interface MusicAppPage {
  readonly page: Page;
  readonly asked: readonly AskedOf[];
}

declare global {
  interface Window {
    heard: string[];
    shownAtFirst: boolean;
    askBoppin: (page: AskedOf) => Promise<unknown>;
  }
}

export interface MusicAppPageOptions {
  readonly at?: string;
  readonly answers?: (page: AskedOf) => Promise<unknown>;
  /** What the extension kept of the native part's last answer, and what the native part says when asked again. */
  readonly catches?: { readonly kept: boolean; readonly now: boolean } | "never read";
  readonly colorScheme?: "light" | "dark";
  readonly reducedMotion?: "reduce" | "no-preference";
  readonly stopped?: boolean;
  readonly extension?: boolean;
}

function safarisBrowser(catches: MusicAppPageOptions["catches"]): string {
  const words = extensionFile("_locales/en/messages.json");
  const { kept, now } = typeof catches === "object" ? catches : {};
  return `let asked = 0;
    const browser = {
      i18n: { getMessage: (key) => (${words})[key].message },
      runtime: {
        sendMessage: async (message) => {
          if ("address" in message) return window.askBoppin(message);
          asked += 1;
          if (asked === 1) throw new Error("Safari ended the background script");
          return { catches: ${now} };
        },
      },
      // As slow as Safari can be, whose answer may come after the page's own scripts have run.
      storage: {
        local: {
          get: () => new Promise((answer) =>
            ${catches === "never read"} || document.addEventListener("DOMContentLoaded", () => answer({ catches: ${kept} }))),
        },
      },
    };`;
}

/** A music app's page with the Safari extension's own files run as its manifest says, the native part's answer given. */
export async function openMusicAppPage(
  newContext: Opener["newContext"],
  options: MusicAppPageOptions = {},
): Promise<MusicAppPage> {
  const { at = SONG, answers = () => Promise.resolve({ goTo: "" }), extension = true, stopped = false } = options;
  const { colorScheme = "light", reducedMotion = "no-preference", catches } = options;
  const context = await newContext({ viewport: PHONE, hasTouch: true, colorScheme, reducedMotion });
  const asked: AskedOf[] = [];
  await context.route("**/*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      headers: { "Content-Security-Policy": POLICY },
      body: A_MUSIC_APPS_PAGE,
    }),
  );
  if (stopped) await context.clock.install();
  if (extension) {
    await context.exposeFunction("askBoppin", (page: AskedOf) => {
      asked.push(page);
      return answers(page);
    });
    const [, scripts = ""] = /"js": \[([^\]]+)\]/u.exec(extensionFile("manifests/release/manifest.json")) ?? [];
    const files = scripts.split('"').filter((name) => name.endsWith(".js"));
    await context.addInitScript({
      content: `if (location.protocol === "https:") {\n${[safarisBrowser(catches), ...files.map((name) => extensionFile(name))].join("\n")}\n}`,
    });
  }
  const page = await context.newPage();
  await page.goto(at);
  if (stopped) await page.clock.pauseAt(Date.now() + 1000);
  return { page, asked };
}
