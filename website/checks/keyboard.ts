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
 * Stands in for a phone's keyboard, as the prototype's Chromium run did (#255): Chromium has none, so
 * `visualViewport` is replaced by one the check shrinks by the keyboard's height. Raising it does what
 * Safari on an iPhone was measured doing: the page may scroll by up to the keyboard's height, the
 * browser scrolls it to bring the focused box up, and then reports the keyboard. A browser may pan the
 * view over the page instead (`offsetTop`), which Chromium can't draw: a check reads what shows as
 * drawn that much higher. `scrolledByPage` counts the page's own calls to `scrollTo`.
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
    window.scrollTo = ((...args: [number, number]) => {
      window.scrolledByPage++;
      browserScrolls(...args);
    }) as typeof window.scrollTo;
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
/** A phone's keyboard, as high as an iPhone's with its suggestion bar, and how far Safari scrolled the page for it there. */
export const KEYBOARD = { height: 336, scrolls: 150 };
/**
 * Safari scrolls the page only for a focused box: `scrolls` is how far, 0 for a keyboard raised with no box
 * focused. `pans` is how far a browser pans the view instead, 0 in Safari.
 */
export const raiseKeyboard = (
  page: Page,
  { height, scrolls, pans = 0 }: { height: number; scrolls: number; pans?: number } = KEYBOARD,
) =>
  page.evaluate(
    (up) => {
      window.keyboardStandIn.raise(up.height, Math.min(up.scrolls, up.height), up.pans);
    },
    { height, scrolls, pans },
  );
/** The keyboard goes as the box loses its focus. */
export const lowerKeyboard = (page: Page) =>
  page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.keyboardStandIn.lower();
  });
