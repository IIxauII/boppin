export const NOT_KEPT = "private, no-store";
// A kept page runs the script it came with: for an hour, and on Back also later, so a deploy reaches its reader late.
const KEPT_FOR_AN_HOUR = "private, max-age=3600";

export function cacheControl(kept: boolean | undefined): string {
  return kept === true ? KEPT_FOR_AN_HOUR : NOT_KEPT;
}
