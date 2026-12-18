import type { Page } from "@playwright/test";

export const CLIPBOARD_ALLOWED = ["clipboard-read", "clipboard-write"];
export const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
