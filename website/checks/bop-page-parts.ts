import { expect, type BrowserContext, type Page } from "@playwright/test";

export const APPLE_BUTTON = 'a.music-app[data-music-app="apple"]';
export const appleState = (page: Page) =>
  page.locator(APPLE_BUTTON).evaluate((a: HTMLAnchorElement) => ({
    search: a.classList.contains("is-search"),
    href: a.href,
    go: Number(getComputedStyle(a.querySelector(".go")!).opacity),
    find: Number(getComputedStyle(a.querySelector(".find")!).opacity),
  }));
export const appleTurnsReal = (page: Page) => expect(page.locator(APPLE_BUTTON)).not.toHaveClass(/is-search/u);

export const COPY_LINK = ".pass-on [data-copy]";
export const SHARE = ".pass-on [data-share]";

// Chromium on Linux has no share sheet, so one is put in where a check needs it.
export const shareSheet = (context: BrowserContext) =>
  context.addInitScript(() => {
    Navigator.prototype.share = function (data) {
      window.shared = data;
      return Promise.reject(new DOMException("closed", "AbortError"));
    };
  });
