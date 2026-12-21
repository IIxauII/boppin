import type { Page } from "@playwright/test";
import { RULES } from "../src/rules/look";

/** The moves run in real time, whatever the page's clock says. */
export const whenStill = (page: Page) =>
  page.evaluate(async () => {
    const moving = [".deck", ".hero"]
      .flatMap((selector) => document.querySelector(selector)!.getAnimations({ subtree: true }))
      .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.all(moving.map((animation) => animation.finished.catch(() => {})));
  });
/** Longer than the record takes to reach any speed and straighten, and a nudge to fade. */
export const RECORD_SETTLES = RULES.giveUp - 500;
export async function boxes<Name extends string>(page: Page, selectors: Readonly<Record<Name, string>>) {
  const measured = await page.evaluate(
    (all: ReadonlyArray<readonly [string, string]>) =>
      all.map(([name, selector]) => {
        const r = document.querySelector(selector)!.getBoundingClientRect();
        const box = {
          left: Math.round(r.left),
          right: Math.round(r.right),
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          width: Math.round(r.width),
          middle: Math.round(r.left + r.width / 2),
        } as const;
        return [name, box] as const;
      }),
    Object.entries<string>(selectors),
  );
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Each of `selectors`' names came back with its box.
  return Object.fromEntries(measured) as Record<Name, (typeof measured)[number][1]>;
}
export const turning = (page: Page, platter: string) =>
  page.locator(platter).evaluate((element) => element.getAnimations().map((animation) => animation.playbackRate));
