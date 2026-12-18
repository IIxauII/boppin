## The Android boppin app

- Paths in this folder's code, comments and docs are relative to `android/`.
- `mise run check` builds nothing here: the Android Build workflow tests, lints and builds every PR that affects the app.
- Run `mise run //android:format` before committing a Kotlin or Gradle file, and break by hand the long lines it names.
- Fix a finding of Android's lint, or leave it out with its reason beside it: in `app/lint.xml` for a rule or a file, with `@SuppressLint` for one place.
- Never edit a file a script writes. Most say so at their head. These can't:
  - `fastlane/metadata/`: the texts files, `mise run //libs/texts:generate`.
  - `app/src/main/res/mipmap-*/` and `fastlane/metadata/android/<language>/images/`: `mise run //tools:icons`.
  - `app/src/main/res/drawable{,-night}/paper_grain.png`: `mise run //libs/look:write`.
- Add a library only when a ticket first needs it. No crash or analytics library, and no GPL or AGPL code.
- No usage reporting: never pass `--scan` to Gradle, and add no Develocity plugin.
- A new screen gets a `capture` in `ScreensTest.kt`, or in `ShareEntryScreensTest.kt` for the Share card. `ScreensTest.kt`'s head says what a test must do.
- Mark a screen's test `@WideWindow` if its layout changes in a window over 880 dp wide, and `@LargestText` if it shows the Paste box, the Bop page or the Share entry.
- A screen that reads the API uses `BuildConfig.API_BASE`. One that draws something moving on its own holds it still when `BuildConfig.SCREENS_RUN` is set.
- Put the `screens` label on a PR's last commit before it is ready. Read `../docs/android.md` before using a label (`screens`, `devices`, `recordings`) or reading a run.
