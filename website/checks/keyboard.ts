import type { BrowserContext, Page } from "@playwright/test";

declare global {
  interface Window {
    keyboardStandIn: {
      raise: (height: number, scrolledBy: number, pannedBy: number) => void;
      lower: () => void;
      zoom: (scale: number) => void;
    };
    scrolledByPage: number;
  }
}

/**
 * Chromium has no keyboard, so raising this one does what Safari on an iPhone was measured doing (#255): the page may
 * scroll by up to the keyboard's height, the browser scrolls the focused box up, and only then reports the keyboard.
 */
export async function installKeyboardStandIn(context: BrowserContext) {
  await context.addInitScript(() => {
    let covered = 0;
    let panned = 0;
    let scale = 1;
    const view = new EventTarget();
    const reads: Record<string, () => number> = {
      width: () => innerWidth,
      height: () => innerHeight - covered,
      offsetTop: () => panned,
      offsetLeft: () => 0,
      pageTop: () => scrollY + panned,
      pageLeft: () => scrollX,
      scale: () => scale,
    };
    for (const [name, read] of Object.entries(reads)) Object.defineProperty(view, name, { get: read });
    Object.defineProperty(window, "visualViewport", { value: view, configurable: true });
    const browserScrolls = window.scrollTo.bind(window);
    window.scrolledByPage = 0;
    window.scrollTo = (to?: Readonly<ScrollToOptions> | number, top?: number) => {
      window.scrolledByPage++;
      if (typeof to === "number") browserScrolls(to, top ?? 0);
      else browserScrolls(to);
    };
    let room: HTMLElement | null = null;
    window.keyboardStandIn = {
      raise(height, scrolledBy, pannedBy) {
        covered = height;
        panned = pannedBy;
        room = document.createElement("div");
        room.style.height = `${height}px`;
        document.documentElement.append(room);
        browserScrolls(0, scrolledBy);
        view.dispatchEvent(new Event("resize"));
      },
      lower() {
        covered = 0;
        panned = 0;
        room?.remove();
        view.dispatchEvent(new Event("resize"));
      },
      zoom(to) {
        scale = to;
        view.dispatchEvent(new Event("resize"));
      },
    };
  });
}
/** An iPhone's keyboard with its suggestion bar, and how far Safari scrolled the page for it there. */
export const KEYBOARD = { height: 336, scrolls: 150 };
/** Safari scrolls the page only for a focused box, and never pans the view over it as other browsers may. */
export const raiseKeyboard = (
  page: Page,
  {
    height,
    scrolls,
    pans = 0,
  }: { readonly height: number; readonly scrolls: number; readonly pans?: number } = KEYBOARD,
) =>
  page.evaluate(
    (up) => {
      window.keyboardStandIn.raise(up.height, Math.min(up.scrolls, up.height), up.pans);
    },
    { height, scrolls, pans } as const,
  );
export const lowerKeyboard = (page: Page) =>
  page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.keyboardStandIn.lower();
  });
