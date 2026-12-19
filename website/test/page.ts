// The Worker's tests read pages with this too, as `@boppin/website/test/page`.
import { parse, type HTMLElement } from "node-html-parser";

export function readPage(markup: string): HTMLElement {
  return parse(markup);
}

export async function pageOf(response: Response): Promise<HTMLElement> {
  return readPage(await response.text());
}

export function the(within: HTMLElement, selector: string): HTMLElement {
  const [found, ...others] = within.querySelectorAll(selector);
  if (found === undefined || others.length > 0)
    throw new Error(`${found === undefined ? "nothing matches" : "more than one element matches"} ${selector}`);
  return found;
}

/** White space reads as a browser draws it, so a gap lost between a text and a link shows. */
export function textOf(element: HTMLElement): string {
  return element.textContent.replaceAll(/[ \t\n\r\f]+/gu, " ").trim();
}

export const says = (within: HTMLElement, selector: string): string => textOf(the(within, selector));

export const eachSays = (within: HTMLElement, selector: string): string[] =>
  within.querySelectorAll(selector).map((element) => textOf(element));

/** Every address linked to, with what its link says. */
export const links = (within: HTMLElement): Array<readonly [says: string, href: string | undefined]> =>
  within.querySelectorAll("a").map((link) => [textOf(link), link.getAttribute("href")] as const);

/** What a search engine (`description`) or a link preview (`og:title`) reads. */
export function meta(page: HTMLElement, name: string): string | undefined {
  return the(page, `meta[name="${name}"], meta[property="${name}"]`).getAttribute("content");
}

/** The `data-` attributes the page's script reads. */
export function bodyData(page: HTMLElement): Record<string, string> {
  return Object.fromEntries(
    Object.entries(the(page, "body").attributes)
      .filter(([name]: readonly [string, string]) => name.startsWith("data-"))
      .map(([name, value]: readonly [string, string]) => [name.slice("data-".length), value]),
  );
}

export interface MusicAppButton {
  readonly musicApp: string;
  readonly search: boolean;
  readonly href: string | undefined;
}

export function musicAppButtons(within: HTMLElement): MusicAppButton[] {
  return within.querySelectorAll("a.music-app").map((button) => ({
    musicApp: button.attributes["data-music-app"]!,
    search: button.classList.contains("is-search"),
    href: button.getAttribute("href"),
  }));
}
