/**
 * For JSON a music app embeds in its pages, which is the music app's to change: every step into it is
 * checked, and a shape boppin doesn't know reads as absent.
 */
export function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}
