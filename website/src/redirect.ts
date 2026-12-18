/** A redirect that no shared cache keeps: where it goes can depend on the reader's cookie. */
export function redirect(
  location: string,
  status: 302 | 303,
  headers: Readonly<Record<string, string>> = {},
): Response {
  const all = new Headers(headers);
  all.set("Location", location);
  all.set("Cache-Control", "private, no-store");
  return new Response(null, { status, headers: all });
}
