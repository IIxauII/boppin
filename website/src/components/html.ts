import { raw } from "hono/html";
import { markupOf } from "./markup";

export class SafeHtml {
  constructor(readonly value: string) {}
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(text: string): string {
  return text.replaceAll(/[&<>"']/gu, (char) => ESCAPES[char] ?? char);
}

type Markup = SafeHtml | string | number | false | null | undefined | readonly Markup[];

function render(value: Markup): string {
  if (value instanceof SafeHtml) return value.value;
  if (value === null || value === undefined || value === false) return "";
  if (typeof value === "object") return value.map((one) => render(one)).join("");
  return escapeHtml(String(value));
}

export function html(strings: TemplateStringsArray, ...values: readonly Markup[]): SafeHtml {
  let out = strings[0] ?? "";
  for (let i = 0; i < values.length; i++) out += render(values[i]) + (strings[i + 1] ?? "");
  return new SafeHtml(out);
}

/** Our own CSS, JS and SVG only: never pass user or upstream text. */
export function trusted(markup: string): SafeHtml {
  return new SafeHtml(markup);
}

/** A shared part in a page not moved to JSX yet. */
export function fromJsx(part: Parameters<typeof markupOf>[0]): SafeHtml {
  return trusted(markupOf(part));
}

/** The body of a page not moved to JSX yet, and its parts in a shared part. */
export function toJsx(markup: SafeHtml) {
  return raw(markup.value);
}
