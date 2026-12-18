import type { Page } from "@playwright/test";

export const OPEN_LINKS_IN = ".open-links";
export const choice = (page: Page, name: string) =>
  page.locator(`${OPEN_LINKS_IN} ul`).getByRole("link", { name, exact: true });
