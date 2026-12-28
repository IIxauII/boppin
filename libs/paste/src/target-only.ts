const TARGET_ONLY: ReadonlyArray<[RegExp, string]> = [
  [
    /(^|\.)amazon\.(?:com|de|co\.uk|co\.jp|fr|it|es|ca|com\.au|com\.br|com\.mx|in|nl|pl|se|sg|ae|sa|eg|com\.tr|com\.be)$/u,
    "Amazon Music",
  ],
  [/(^|\.)soundcloud\.com$/u, "SoundCloud"],
  [/(^|\.)qobuz\.com$/u, "Qobuz"],
];

/** The music app of `host` that boppin only links to, by its name: no paste of its links makes a bop. */
export function targetOnlyMusicApp(host: string): string | null {
  return TARGET_ONLY.find(([pattern]: readonly [RegExp, string]) => pattern.test(host))?.[1] ?? null;
}
