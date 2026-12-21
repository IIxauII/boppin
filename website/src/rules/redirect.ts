import { NOT_KEPT } from "./cache-control";

/** Where it goes can depend on the reader's cookie, so no shared cache may keep it. */
export function redirect(
  location: string,
  status: 302 | 303,
  headers: Readonly<Record<string, string>> = {},
): Response {
  const all = new Headers(headers);
  all.set("Location", location);
  all.set("Cache-Control", NOT_KEPT);
  return new Response(null, { status, headers: all });
}
