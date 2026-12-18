export class SafeHtml {
  constructor(readonly value: string) {}
  toString(): string {
    return this.value;
  }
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

export function html(strings: TemplateStringsArray, ...values: Markup[]): SafeHtml {
  let out = strings[0] ?? "";
  for (let i = 0; i < values.length; i++) out += render(values[i]) + (strings[i + 1] ?? "");
  return new SafeHtml(out);
}

/** Our own CSS, JS and SVG only: never pass user or upstream text. */
export function trusted(markup: string): SafeHtml {
  return new SafeHtml(markup);
}

/**
 * A text whose values are markup, such as a link: the text is escaped, the markup is not. Each
 * value is first a marker of NUL characters, which no text holds and escaping leaves alone.
 */
export function withMarkup<Value extends string>(
  text: (values: Record<Value, string>) => string,
  markup: Record<Value, SafeHtml>,
): SafeHtml {
  const names = Object.keys(markup) as Value[];
  const markers = Object.fromEntries(names.map((name) => [name, `\u0000${name}\u0000`])) as Record<Value, string>;
  return trusted(
    escapeHtml(text(markers)).replaceAll(
      /\u0000([A-Za-z0-9]+)\u0000/gu,
      (marker, name: string) => (markup as Record<string, SafeHtml>)[name]?.value ?? marker,
    ),
  );
}

export function link(href: string, text: string): SafeHtml {
  return html`<a href="${href}">${text}</a>`;
}
