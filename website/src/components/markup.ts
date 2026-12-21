import { raw } from "hono/html";

type Drawing = { readonly toString: () => string | Promise<string> };

/** Pages are drawn in one go, as the warm-up can't wait: a component that does would show as "[object Promise]". */
export function markupOf(drawing: Drawing): string {
  const markup = drawing instanceof Promise ? drawing : drawing.toString();
  if (typeof markup !== "string") throw new TypeError("a component waits, and a page is drawn in one go");
  return markup;
}

/** For a drawing no request changes, at the top of a file: Hono is slow with each `<svg>`. */
export function drawnOnce(drawing: Drawing) {
  return raw(markupOf(drawing));
}
