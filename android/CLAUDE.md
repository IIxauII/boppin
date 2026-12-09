## The Android boppin app

- **Checked on GitHub's runners, on every PR.** The Android Build workflow
  (`../.github/workflows/android-build.yml`) runs the unit tests and builds the debug app when
  `mise run --affected` finds the Android boppin app affected; its last job, "Android Build", is a
  required check on `main`. `mise run check` builds nothing here. Read a failure with
  `gh run view <id> --log-failed`.
- **Written by a script, changed at its source, never here:** `fastlane/metadata/` (the texts files) and
  the launcher icon in `app/src/main/res/mipmap-*/` (the record in `../website/public/favicon.svg`).
  `../docs/development.md` names each script.
- **Libraries** (#53): AndroidX, Compose, coroutines, OkHttp, Coil and kotlinx.serialization, each
  added by the ticket that first needs it, and JUnit and Robolectric for the unit tests. No crash or analytics
  library, and no GPL or AGPL code.
- **Written by a script, changed at its source, never here:** `app/src/main/res/values*/strings.xml`
  (the texts files, "Texts" in `../docs/development.md`).
- **Written by a script, changed at its source, never here:** the music apps' marks,
  `app/src/main/res/drawable*/music_app_*.xml` (the Catalog, `mise run //libs/catalog:marks`). A mark
  in the ink takes `@color/ink`, so it turns white at night as text does; one with shades has a
  `drawable-night/` twin.
- **Usage reporting is off in every tool with a switch** (#53). Gradle publishes a Build Scan only
  when asked: never pass `--scan`, and add no Develocity plugin.
