## The Android boppin app

Jetpack Compose with Material 3, Android 8 and up (`minSdk` 26), targeting the newest SDK. One `:app`
module, Kotlin DSL. Its libraries are AndroidX and Compose; coroutines, OkHttp, Coil and
kotlinx.serialization come when a ticket first needs them, and JUnit is for the unit tests alone
(#53). No other library, no crash or analytics library, and no GPL or AGPL code from anyone else.

- `gradle.properties`: the application ID (`boppin.applicationId`) and the version numbers
  (`boppin.versionName`, `boppin.versionCode`). They live here, not in a build file, so no release
  step edits code: a release passes its own with `-P`.
- `gradle/libs.versions.toml`: every plugin's and library's version. The Android plugin compiles
  Kotlin itself, so no Kotlin plugin is applied but Kotlin's Compose plugin, whose version is the
  Kotlin version and moves the Android plugin's Kotlin up to it.
- `gradlew`, `gradlew.bat` and `gradle/wrapper/`: the Gradle wrapper. A new Gradle version changes
  `distributionUrl` and `distributionSha256Sum` in `gradle-wrapper.properties` and the jar; the
  Android Build workflow fails on a jar whose checksum isn't the one Gradle published for that version.
- `app/build.gradle.kts`: the boppin app's build. `compileSdk` is the newest SDK with its minor
  release, which Compose asks for; `targetSdk` is the same SDK, and a target has no minor part.
- `app/src/main/`: the boppin app. `MainActivity` draws edge to edge, and nothing opts out of what
  the newest target requires: no `android:enableOnBackInvokedCallback="false"` in the manifest and
  no `onBackPressed`, so Back is the system's, taken through Compose's `BackHandler` where a screen
  needs it. The wordmark (`res/drawable/wordmark.xml`) is boppin.de's (`LOGO` in
  `../website/src/layout.ts`), copied as a vector drawable: a change there is copied here.
- `app/src/test/`: the unit tests, which run on the JVM with no device.
- `fastlane/metadata/android/`: Google Play's listing, which `../libs/texts/generate.mjs` writes
  from the texts files: a listing text changes there, never here.

Nothing native runs on the Linux machine: no JDK, no Gradle, no Android SDK, no emulator. The Android
Build workflow (`../.github/workflows/android-build.yml`) builds and checks the boppin app on
GitHub's Linux runner, on every PR: `./gradlew testDebugUnitTest`, then `./gradlew assembleDebug`. It
skips that work when `mise run --affected` finds the Android boppin app unaffected, and its last job,
"Android Build", is a required check on `main`. Read a failure in the run's log
(`gh run view <id> --log-failed`): a failing test prints its whole failure there. `mise run check`
builds nothing here.

Usage reporting is off in every tool with a switch (#53): `gradle.properties` stops Kotlin's Gradle
plugin writing its usage statistics. Gradle publishes a Build Scan only when asked with `--scan`:
never pass it, and add no Develocity plugin.

mise knows this folder only from `[monorepo.projects."custom:android"]` in the root `mise.toml`: a
library the Android boppin app starts reading goes in its `depends_add`, so a change to that library
builds it.

Paths in this folder's code, comments and docs are relative to `android/`. The repo's rules are in the
root `CLAUDE.md`.
