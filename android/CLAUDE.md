## The Android boppin app

- **Checked on GitHub's runners, on every PR.** The Android Build workflow
  (`../.github/workflows/android-build.yml`) runs the unit tests, builds the debug app and its UI tests,
  and checks its format and lint when the PR affects the Android boppin app (`../.github/app-affected.sh`); its last
  job, "Android Build", is a required check on `main`. It runs on `main` too, after a merge that affects the app, to save the Gradle cache
  every PR's run reads. `mise run check` builds nothing here. Read a failure with
  `gh run view <id> --log-failed`.
- **Formatted by ktlint.** Run `mise run //android:format` before a commit that touches a Kotlin or Gradle file, and
  break by hand the long lines it names. Android Build fails on a file that isn't formatted. ktlint passes a comment,
  or a string alone on its line, that is over 120 columns. A new Kotlin file a script writes goes in
  `.editorconfig`'s list of files left out.
- **Linted by Android's own lint**, the Android Gradle plugin's. Android Build fails on a warning too, and its log
  ends with each finding's rule, file and line; `./gradlew lintDebug` runs it where there is an Android SDK. Fix a
  finding, or leave it out with its reason beside it: in `app/lint.xml` for a rule or a file, with `@SuppressLint` for
  one place in the code. A resource the code finds by name alone goes in `app/src/main/res/raw/keep.xml`.
- **Written by a script, changed at its source, never here.** A written source file says so at its head; these can't:
  - `fastlane/metadata/` (the texts files), and
    the launcher icon in `app/src/main/res/mipmap-*/` and Play's icon and feature graphic in
    `fastlane/metadata/android/<language>/images/` (the icon script, `mise run //tools:icons`, from the record in
    `../website/public/favicon.svg` and the wordmark in `../website/src/wordmark.ts`).
  - the paper grain's tile in `app/src/main/res/drawable{,-night}/paper_grain.png` (the look,
    `mise run //libs/look:write`).
- **Libraries** (#53): AndroidX, Compose, coroutines, OkHttp, Coil and kotlinx.serialization, each
  added by the ticket that first needs it, JUnit and Robolectric for the unit tests, and Compose's accessibility
  checks (Google's Accessibility Test Framework) for the UI tests. No crash or analytics
  library, and no GPL or AGPL code.
- **Usage reporting is off in every tool with a switch** (#53). Gradle publishes a Build Scan only
  when asked: never pass `--scan`, and add no Develocity plugin. The Android Gradle plugin and its lint report their
  use only where a person opted in to it in Android Studio (`hasOptedIn` in `~/.android/analytics.settings`).
- **UI tests** (`app/src/androidTest/`): a screen added to the boppin app gets a `capture` in
  `ScreensTest.kt`, whose head says what a test must do, or, for the Share card, in
  `ShareEntryScreensTest.kt`. The store listing's screens are `ListingScreensTest.kt`'s, in English and German. No test may count on what another left on the emulator: the orchestrator
  clears the app's data before each one. A screen that reads the API, or draws something that moves on its own, reads `BuildConfig.API_BASE` and
  `BuildConfig.SCREENS_RUN` (`gradle.properties`), so a Screens run holds it still. A screen whose layout
  changes in a window over 880 dp wide marks its test `@WideWindow`, for Screens's `wide` pass on a tablet.
  A screen that isn't the boppin app's own, such as the system's share sheet, is taken with `lookAt` and never
  compared.

### Screens

To see what the boppin app looks like, put the `screens` label on the PR (`gh pr edit <n> --add-label
screens`); to run it again on a later commit, take it off and put it back. The same label starts iOS
Screens, and each workflow takes its app's screens only when the PR affects that app. Run it when you
want to see something, and once on the PR's last commit before it is ready. The head of
`../.github/workflows/android-screens.yml` says what the run does and compares.

- Its files: `gh run download <run-id> -n android-screens -D <folder>` holds the screens, the diffs,
  the pictures only looked at in `looked-at/` (the largest text size's, and the system's screens such as the
  Second share sheet) and `commit.txt`; `-n android-screens-light` (or `-dark`,
  `-wide`, `-largest-text`) adds the recording, the test report, logcat and the emulator's log. Look at them,
  and link the ones the PR should show from the `screenshots` branch, whose `CLAUDE.md` says how
  (`git show origin/screenshots:CLAUDE.md`).
- Every pass checks each screen's accessibility as it is taken
  (`app/src/androidTest/kotlin/de/boppin/AccessibilityChecks.kt`). A failure reads `<picture's name> fails <n>
  accessibility check(s):`, then one line per fault: the check (`TextContrastCheck`,
  `SpeakableTextPresentCheck`, ...), the element in quotes (its test tag, else its content description, else
  its text) and where it is on screen, and the framework's own message, which for contrast names the colours and
  the ratio. Fix the screen. A fault that isn't one goes in `falseAlarms` there, with the run that showed it:
  the check's class, the element as quoted, and why a person using large text or TalkBack is not let down. A
  test of the Paste box, the Bop page or the Share entry is marked `@LargestText` (in `Capture.kt`), so the
  pass at the largest text size takes and checks it too.
- A UI test named in a run's warning passed only on its second try: it often needs a fix, not the second run.
  Run `mise run //tools:ui-test-failures` before changing a test's wait or the second run.
- References are recorded from a run's own pictures, on the runner Screens uses: the `screenshots`
  branch's `CLAUDE.md` says how. They go under `references/android/<commit sha>/`, and
  `references.txt` names that sha in the same PR. Push the new line as a commit of its own on top of
  the commit the pictures are of: the next run then boots no emulator and compares that commit's
  pictures.
- When GitHub changes the runner's image or the emulator and every screen differs by a little, record
  a fresh set in a PR that changes nothing else. A new status bar height fails "Ready the emulator" by name
  first: the set's height goes in that PR, in the workflow's `STATUS_BAR` for the phone or the `wide` pass's
  `status-bar` for the tablet.

### Devices

To see a PR on Android 8, the oldest Android the boppin app takes, put the `devices` label on it, as with
`screens`; the same label starts iOS Devices, and each boots its emulator or simulator only when the PR
affects its app. Run it on a PR that changes a screen's layout or calls an Android API newer than 26. Its two
jobs, Android 8 and the newest Android, are part of the Android release's gate with the live test: a failure in
one stops the upload. The head of `../.github/workflows/android-devices.yml` says what the run does and when
else it runs.

- Its files: `gh run download <run-id> -n android-devices-screens-android-8 -D <folder>` (or
  `-newest-android`) holds the screens, the test report, logcat and the emulator's log. Nothing is compared:
  look at every Android 8 screen for what Android 8 draws differently from the Screens run (a missing mark, a
  font, a colour); link the ones the PR should show, as for Screens.
- What Android 8 can't do (`ScreensTest.kt`'s head says how a test leaves it out): the claim on boppin.de
  leaves no query out before Android 15, so there a link with `?music-app`, `?made` or `?show` opens in the
  boppin app too; `pm set-app-links`, which approves boppin.de for a UI test, exists from Android 12.
- How a small Android phone draws a screen is untested: owner's decision, 10 Dec 2026. Devices runs no
  accessibility checks; Android Screens runs them.
- A failed nightly run (`gh run list --workflow android-devices.yml --event schedule`) is fixed in a PR of
  its own.

### Live test

The Android Live Test workflow (`../.github/workflows/android-live.yml`) proves app → boppin.de → app for
real, with `app/src/androidTest/kotlin/de/boppin/LiveTest.kt`. The workflow's head says when it runs, the
test's head what it does. Its files: `gh run download <run-id> -n android-live -D <folder>`.

### Recordings

To show the boppin app in motion, put the `recordings` label on the PR, as with `screens`. The Android
Recordings workflow films each scene in `app/src/androidTest/kotlin/de/boppin/RecordingsTest.kt` with
animations on and off, on the phone and on the tablet. Its head says what it runs. Give a change to motion a
scene there.

- Its files: `gh run download <run-id> -n android-recordings-phone -D <folder>` (or `-wide`) holds the
  clips in `recordings/`, one per scene, each beside a picture of its frames. Link the ones the PR shows from
  the `screenshots` branch, as for Screens.

Paths in this folder's code, comments and docs are relative to `android/`.
