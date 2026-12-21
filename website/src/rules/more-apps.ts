const MARKS_ON_MORE_APPS = 4;

export function marksOnMoreApps<Id extends string>(moreApps: readonly Id[]): Id[] {
  return moreApps.slice(0, MARKS_ON_MORE_APPS);
}
