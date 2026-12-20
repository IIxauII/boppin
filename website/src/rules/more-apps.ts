const MARKS_ON_MORE_APPS = 4;
// TIDAL's Design Guidelines forbid overlapping its diamond.
const NEVER_STACKED: ReadonlySet<string> = new Set(["tidal"]);

export function marksOnMoreApps<Id extends string>(moreApps: readonly Id[]): Id[] {
  return moreApps.filter((musicApp) => !NEVER_STACKED.has(musicApp)).slice(0, MARKS_ON_MORE_APPS);
}
