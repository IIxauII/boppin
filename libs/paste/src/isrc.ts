import { anyCase } from "./any-case";

export const ISRC_PATTERN = anyCase(/^(?:isrc[\s:]*)?([A-Za-z]{2})[-\s]?([A-Za-z0-9]{3})[-\s]?(\d{2})[-\s]?(\d{5})$/u);

export function asIsrc(text: string): string | null {
  const parts = ISRC_PATTERN.exec(text.trim());
  return parts === null ? null : parts.slice(1).join("").toUpperCase();
}
