import type { Page } from "@playwright/test";
import { turning } from "./drawn";
import { keys } from "./paste-box";

export const holds = (page: Page) =>
  page.locator("form.convert").evaluate((form: HTMLFormElement) => {
    const input = form.querySelector<HTMLInputElement>("#url")!;
    const probe = document.createElement("span");
    probe.style.color = "var(--muted)";
    form.append(probe);
    const muted = getComputedStyle(probe).color;
    probe.remove();
    const tryAgain = form.querySelector<HTMLElement>(".try-again");
    return {
      box: input.value,
      ink: getComputedStyle(input).color === muted ? "grey" : "full",
      told: form.querySelector(".bopping[role=status]")?.textContent ?? null,
      note: document.querySelector("#error")?.textContent ?? null,
      tryAgain: tryAgain !== null && tryAgain.checkVisibility() ? tryAgain.textContent : null,
      focused: document.activeElement === input,
    };
  });

export async function triesToType(page: Page) {
  const typing = async () => {
    const { focused } = await holds(page);
    await keys(page, " x");
    await page.keyboard.press("Enter");
    return focused;
  };
  await page.locator("#url").click();
  const tapped = await typing();
  await page.locator("#url").press("Tab");
  await page.keyboard.press("Shift+Tab");
  return { tapped, tabbed: await typing() };
}

export const now = (page: Page) => page.evaluate(() => performance.now());

export const rpm = (page: Page) => turning(page, ".deck .platter");
