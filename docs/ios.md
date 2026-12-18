# Working on the iOS boppin app

Paths here are relative to the repo's root.

## swift-format

- Format: `swift format --in-place --recursive ios`.
- Check: `swift format lint --strict --recursive ios`. Fix by hand what is left after formatting.
- On Linux, run both with the repo mounted in the `swift:6.4.4-noble` image. It matches the Xcode in `.github/workflows/ios-build.yml`: a new Xcode there needs a new image here.
- A script that writes a Swift file puts `// swift-format-ignore-file` at its head.

## Reading a run

- A failed build: `gh run view <id> --log-failed`.
- A failed nightly run is fixed in a PR of its own. To find one: `gh run list --workflow <file> --event schedule`, with `ios-screens.yml`, `ios-devices.yml` or `ios-live.yml`.
- A test named in a run's warning passed only on its second try: it often needs a fix, not the second run. Run `mise run //tools:ui-test-failures` before changing a test's wait, the second run or which tests a job runs.
- The head of each workflow says what it does and when it runs.

## Screens

Shows what the app looks like and compares it with the references.

1. Wait until the required checks are green and there is something to see. A run holds one of the account's five Mac runners for some 20 minutes, and every PR's iOS Build waits for the same five.
2. `gh pr edit <n> --add-label screens`. The label starts Android Screens too; each runs only when the PR affects its app.
3. When the run ends: `gh run download <run-id> -n ios-screens -D <folder>`. Look at the screens, and link the ones the PR should show from the `screenshots` branch (`git show origin/screenshots:CLAUDE.md`).
4. Run it once more on the PR's last commit before it is ready: take the label off and put it back. Let a run end first, since putting the label back cancels it.

Also add `screens-nightly` to a PR that changes how text grows, the Share entry, Share boppin link, Open in boppin or their Share card, "next time?" or Auto-open. Its screens are saved to the run and never compared, so look at them.

### Recording references

When a screen is new or changed as you meant:

1. Record the set as `git show origin/screenshots:CLAUDE.md` says.
2. Push the new line of `ios/references.txt` as a commit of its own, on top of the commit the pictures are of. The next run then boots no simulator and compares that commit's pictures. When it takes its own after all, its summary says why.

When GitHub changes the runner's image and every screen differs by a little, record a fresh set in a PR that changes nothing else.

## Devices

Shows a PR on the smallest iPhone and on an iPad. Nothing is compared.

1. Put the `devices` label on the PR, as with `screens`.
2. `gh run download <run-id> -p 'ios-devices-screens-*' -D <folder>`.
3. Look at every screen for what is cut off, overlaps or doesn't fit, and link the ones the PR should show, as for Screens.

## Live test

Proves app → boppin.de → app for real (`ios/UITests/LiveTests.swift`). Its files: `gh run download <run-id> -n ios-live -D <folder>`.

## A prototype's workflow

A prototype that needs a Mac brings a workflow of its own, on its branch only. It shares the Mac runners with every PR's iOS Build, so:

- Name the file `prototype-<what it tries>.yml`, and start it on a push to its own branch alone.
- Run one job, on the newest iOS. Add a second iOS only when the question is about that iOS.
- Set `timeout-minutes: 20`, and a `concurrency` group for the branch with `cancel-in-progress: true`.
- Delete the file in the commit that ends the prototype. Its runs stay listed under Actions until the owner switches the workflow off there: the agents' token may not.
