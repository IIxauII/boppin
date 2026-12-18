# Running and reading the Android workflows

Each workflow's head, in `.github/workflows/`, says what it does and when it runs.

A label starts a run: `gh pr edit <n> --add-label screens`. To run it again on a later commit, take the label off and put it back. `screens` and `devices` start the iOS boppin app's workflow too, and each boots something only when the PR affects its app.

Look at the pictures a run took, and link the ones the PR should show from the `screenshots` branch: `git show origin/screenshots:CLAUDE.md` says how.

## Android Build

- Read a failure with `gh run view <id> --log-failed`. The lint step's log ends with each finding's rule, file and line.
- With an Android SDK, `./gradlew lintDebug` in `android/` runs the lint.
- ktlint passes a comment, or a string alone on its line, that is over 120 columns.
- The Android Gradle plugin and its lint report their use only where a person opted in to it in Android Studio (`hasOptedIn` in `~/.android/analytics.settings`).

## Screens

Label: `screens`. Use it when you want to see something, and once on the PR's last commit before it is ready.

- `gh run download <run-id> -n android-screens -D <folder>`: the screens, the diffs, `commit.txt`, and in `looked-at/` the pictures that are never compared (the largest text size's and the system's screens).
- `-n android-screens-light` (or `-dark`, `-wide`, `-largest-text`): the recording, the test report, logcat and the emulator's log.

### An accessibility failure

It reads `<picture's name> fails <n> accessibility check(s):`, then one line per fault: the check, the element in quotes (its test tag, else its content description, else its text), where it is on screen, and the framework's message. For contrast, the message names the colours and the ratio.

Fix the screen. A fault that isn't one goes in `falseAlarms` in `android/app/src/androidTest/kotlin/de/boppin/AccessibilityChecks.kt`, with the check's class, the element as quoted, the run that showed it, and why a person using large text or TalkBack is not let down.

### A test that passed on its second try

A run's warning names it. It often needs a fix, not the second run. Run `mise run //tools:ui-test-failures` before changing a test's wait or the second run.

### Recording references

Record a new set when a screen changed as you meant, or is new: `git show origin/screenshots:CLAUDE.md`, "Recording a set".

- Push the new line of `android/references.txt` as a commit of its own, on top of the commit the pictures are of. The next run then boots no emulator and compares that commit's pictures.
- When GitHub changes the runner's image or the emulator and every screen differs by a little, record a fresh set in a PR that changes nothing else. If "Ready the emulator" fails on the status bar's height, the new height goes in that PR too.

## Devices

Label: `devices`. Use it on a PR that changes a screen's layout or calls an Android API newer than 26.

- `gh run download <run-id> -n android-devices-screens-android-8 -D <folder>` (or `-newest-android`): the screens, the test report, logcat and the emulator's log.
- Nothing is compared. Look at every Android 8 screen for what it draws differently from the Screens run: a missing mark, a font, a colour.
- Fix a failed nightly run in a PR of its own: `gh run list --workflow android-devices.yml --event schedule`.

## Live test

`gh run download <run-id> -n android-live -D <folder>`. `LiveTest.kt`'s head says what the test does.

## Recordings

Label: `recordings`. Give a change to motion a scene in `android/app/src/androidTest/kotlin/de/boppin/RecordingsTest.kt`.

`gh run download <run-id> -n android-recordings-phone -D <folder>` (or `-wide`) holds the clips in `recordings/`, one per scene, each beside a picture of its frames.
