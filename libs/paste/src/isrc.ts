// Country (2 letters), registrant (3 letters or digits), year (2 digits), number (5 digits).
// Written with or without hyphens or spaces between the parts, often after "ISRC".
/** Also what the landing page's script tells an ISRC by. */
export const ISRC_PATTERN = /^(?:isrc[\s:]*)?([a-z]{2})[-\s]?([a-z0-9]{3})[-\s]?(\d{2})[-\s]?(\d{5})$/i;

/** Also reads the ISRC an artist typed into a music app, in whichever of these forms. */
export function asIsrc(text: string): string | null {
  const parts = ISRC_PATTERN.exec(text.trim());
  return parts === null ? null : parts.slice(1).join("").toUpperCase();
}
