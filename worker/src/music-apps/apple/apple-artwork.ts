import { anyCase } from "@boppin/paste";

const ARTWORK_SIZE = anyCase(/\/[^/]*\.(?:jpe?g|png|webp)$/u);

/** Any Apple artwork URL ends in a size segment (`100x100bb.jpg`, `1200x630wp-60.jpg`) that sets the size served. */
export function artwork600(url: unknown): string | null {
  if (typeof url !== "string" || url.length === 0) return null;
  return url.replace(ARTWORK_SIZE, "/600x600bb.jpg");
}
