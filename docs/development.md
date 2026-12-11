# Develop and deploy

## Folders

- `worker/`: the Worker: its code, tests, recorded responses, D1 migrations and
  `wrangler.jsonc`.
- `website/`: boppin.de's pages, their browser-side scripts, the Saved music app rules that pick what
  a page shows, the static files in `public/`, the page checks and the pages' tests. The Worker
  imports it as `@boppin/website` and serves it in the same deploy; the website imports only
  the libraries, never the Worker.
- `libs/catalog/`: a library the Worker and the pages import as `@boppin/catalog`: the Catalog,
  the Worker's order of its music apps by country, and their marks. `scripts/write-marks.ts`
  (`mise run //libs/catalog:marks`) writes the marks into the iOS and Android boppin apps;
  `mise run check` fails until it has run after a change to them.
  `answers/` holds what `GET /api/v<N>/music-apps` answers (see "Saved answers" in the root
  `CLAUDE.md`).
- `libs/bop/`: a library the Worker and the pages import as `@boppin/bop`: a bop and its links,
  the Live links a bop page is sent, and share IDs. It builds on `@boppin/catalog`.
- `libs/paste/`: a library the Worker and the pages import as `@boppin/paste`: reading a paste.
  Link and ISRC patterns, how each source music app's links read, refusals, and what the
  Suggestions share. It builds on `@boppin/bop` and `@boppin/catalog`.
  `answers/` holds the Suggestions and the refusals the app endpoints answer (see "Saved answers"
  in the root `CLAUDE.md`).
- `libs/texts/`: every translated text, in `en.json` and `de.json`, and the script that writes
  each build's texts from them into `generated/`, the iOS boppin app's String Catalog into
  `ios/BoppinKit/`, the Android boppin app's string resources into `android/app/src/main/res/`,
  and the store listings into `ios/fastlane/metadata/` and
  `android/fastlane/metadata/android/`. The Worker imports its texts as `@boppin/texts/worker`, the website its own as
  `@boppin/texts/website`, so a text change counts as a change of all three. The tools read the
  store listing images' texts as `@boppin/texts/listing`.
- `ios/`: the iOS boppin app (SwiftUI) and `BoppinKit`, the Swift package its parts share. It
  builds only on GitHub's runners: see `ios/CLAUDE.md`.
- `android/`: the Android boppin app (Jetpack Compose), its string resources and Google Play's
  listing, which the texts script writes, and `package.json` and `release.config.mjs`, which the Android Release workflow
  reads. It builds only on GitHub's runners: see `android/CLAUDE.md`.
- `tools/`: scripts that are no build of their own: the Site checks, the deploy's smoke check, the
  PR title check, the icon script (`icons.ts`), which draws the boppin apps' icons from the record in
  `website/public/favicon.svg`, the store listing images' tool (`listing/`), and for the boppin apps'
  Screens workflows the picture comparison and the stand-in server.

Each folder is a pnpm workspace package with its own `package.json` and `mise.toml`. One
`pnpm-lock.yaml`, `GLOSSARY.md` and `docs/adr/` serve the whole repo.

A library's `cases/` holds rule cases: hand-written JSON, one case a line, for a rule that boppin.de
and the boppin apps must follow alike, such as the Saved music app moving to the front. Each
build's tests read every case of the rules it follows: the website's (`website/test/rule-cases.test.ts`),
and the iOS boppin app's (`ios/BoppinKit/Tests/BoppinKitTests/`), which follows the pasted cases of
`libs/paste/cases/link-row.json`, `libs/paste/cases/song-search-letters.json`, the cut at `shown` in
`libs/catalog/cases/saved-music-app-first.json`, and `libs/bop/cases/live-links.json` and
`libs/bop/cases/auto-open.json`, and the Android boppin app's (`android/app/src/test/kotlin/de/boppin/`), which
follows `libs/paste/cases/link-row.json`, `libs/paste/cases/song-search-letters.json`,
`libs/catalog/cases/saved-music-app-first.json` and `libs/bop/cases/live-links.json`, so far.
`libs/paste/cases/the-wait.json` pins the wait, from a paste, a pick or a Claimed link to its Bop page or
its refusal: what holds at a given moment, the 2 s, the 15 s and the record's three speeds. The website's
tests follow its cases for a paste and a pick, Back among them as a page the browser's cache brings back;
boppin.de has no Claimed-link wait. The Android boppin app's tests (`TheWaitTest.kt`) follow its cases for a
paste and a pick, Back among them as the system's Back; its Claimed-link wait comes with Claimed links. Its Share
entry waits on the same clock (`Wait.kt`), tested on its own in `ShareEntryTest.kt`: the cases pin no share. The
iOS boppin app's tests don't follow it yet.

## Develop

Needs Node 22.12 or newer (not 23) and pnpm 12. [mise](https://mise.jdx.dev) installs the
pinned versions from the root `mise.toml`:

```sh
mise install                       # Node and pnpm from mise.toml
mise run install                   # pnpm install --frozen-lockfile, every folder
pnpm -C worker run migrate:local   # create the local D1 index tables
pnpm -C worker run dev             # http://localhost:8787
mise run check                     # every folder's check: the gate before a PR
```

Without mise, install pnpm at the version `mise.toml` pins, then run
`pnpm install --frozen-lockfile` in place of the first two lines and
`pnpm -r run typecheck && pnpm -r run lint && pnpm -r test` in place of the last. With mise but no
shell activation, prefix the `pnpm` lines with `mise x --`.

A folder's `check` is its typecheck, its lint and its tests. The lint is oxlint, for mistakes
only, such as a promise nobody awaits, a condition that can't come out otherwise, an unused import
or a test left as `.only`: the root `.oxlintrc.jsonc` holds the rules, and the reason for each one
turned off.

`mise run //worker:coverage` runs the Worker's tests and prints how much of each file they ran,
the website's and the libraries' too, with the line-by-line report in `worker/coverage/`, which git
ignores. Every Node folder has the task for its own tests (`mise run '//...:coverage'` runs them
all); it is no part of `mise run check` or of any workflow.

mise sends usage to its versions host unless told not to. The workflows turn it off; to do the same on
your machine: `mise settings set use_versions_host false` and
`mise settings set use_versions_host_track false`.

wrangler's usage reporting is off in `worker/wrangler.jsonc`. One prompt ignores that setting: the
offer to update Cloudflare's agent skills, which wrangler shows only if you once installed them with
`wrangler --install-skills`. To turn it off there too: `pnpm exec wrangler telemetry disable` in `worker/`.

mise runs in monorepo mode: a folder's own tasks run as `//<folder>:<task>` from anywhere in
the repo, so `mise run //worker:check` runs the Worker's typecheck, lint and tests alone. A bare task
name means the nearest folder's task: `mise run check` at the root runs every Node folder's
`check`, inside `worker/` only the Worker's. From inside a folder, write a root task as
`//:<task>`. The root `check` names each Node folder's `check` in the root `mise.toml`, so it
runs nothing native and works on a machine without Xcode or Android tools: a new Node folder
adds its `check` there.

pnpm runs a dependency's build script only if `pnpm-workspace.yaml` lists it under
`allowBuilds`; `mise run install` fails on one that isn't listed.

The Worker's tests run in the Workers runtime and never touch the network: they answer from
recorded responses in `worker/test/fixtures/`, whose README says where and how each was
recorded. The website's and the libraries' tests run under Node.

The Worker's tests also write the answers of the boppin apps' endpoints to
`libs/<subject>/answers/saved/`, and fail when one changes. `mise run //worker:test -- -u`
rewrites them on purpose.

The pages' browser-side scripts (bop page and landing page) are covered by
`mise run page-checks`, which runs the real pages in Chromium with Playwright Test. It isn't
part of `mise run check`: run it after a change to `website/src/`, `website/checks/` or a library
module the website imports. Install Chromium once with `mise run browsers` (asks for sudo).
`mise run page-checks -- -g "<words of a check's name>"` runs one check alone. A failed check
leaves a screenshot and a trace under `website/checks/results/`; in `website/`,
`pnpm exec playwright show-trace <trace.zip>` opens the trace.

## Texts

A page answers in German for a browser whose `Accept-Language` asks for German, and in English
otherwise; its markdown is always English. A text a person reads lives in `libs/texts/`, once in
`en.json` and once in `de.json`, under the same name:

```json
"bopMissingTitle": { "builds": ["worker"], "text": "This link doesn't exist" }
```

- `builds` names every build that uses the text: `worker`, `website`, `ios`, `android`, the store listings
  `appStore` and `googlePlay`, `listing`, the store listing images' headlines and the words on
  their drawn screens, and `iosShareLink` and `iosOpen`, Share boppin link's and Open in boppin's titles in the
  share sheet. The script writes a text only into the builds it names, so a build
  that doesn't name it can't use it.
- A listing text fills one field of each store it names, fixed in `STORES` in
  `libs/texts/generate.mjs` with the store's limit: `storeDescription` is both stores'
  description. A listing text holds no value, and the check fails on one over its limit in either
  language, characters counted, keywords in bytes. Its file in `fastlane/metadata/` has no newline at its
  end, since Google Play's upload sends a file as it is. Apple's keywords name no other app.
- `storeReleaseNote` is one generic note for every release, in both stores: nobody writes one per
  release. Play gets it as its change notes, `changelogs/default.txt`, which fastlane sends for
  every version code with no file of its own, so the note keeps to Play's 500 characters. If Apple
  rejects a feature release for it (App Review Guideline 2.3.12), the `feat:` PR replaces it in
  both languages with a line naming the feature, and the first PR after that release is public puts
  the generic note back. The line goes to Play too: if Play's note should stay, that PR gives each
  store a note of its own in `STORES`.
- A value goes in braces, as `{musicApp}`, and is named the same in both languages. Any other
  brace is refused, and so is a `%` in a text for `ios` or `android`, and a word Java reserves (`new`,
  `null`) as the name of a text for `android`.
- German says "du". Song details, music app names, "boppin" and "Bop" stay as they are.

After a change, run `mise run //libs/texts:generate` and commit what it wrote with it:
`libs/texts/generated/`, `ios/BoppinKit/Sources/BoppinKit/Localizable.xcstrings`,
`android/app/src/main/res/values*/strings.xml`, `ios/fastlane/metadata/`,
`android/fastlane/metadata/android/`, `ios/ShareLink/*.lproj/InfoPlist.strings` and
`ios/Open/*.lproj/InfoPlist.strings`. It removes any other file in
`generated/`, and a store field's file that no text fills, but leaves the rest of fastlane's
folders alone: their images, the stores' settings and one version code's change notes
(`changelogs/<version code>.txt`, which Play would get in place of the generic note, unchecked). The code
then reads the text by its name, as `TEXTS[language].bopMissingTitle`, or with values as
`TEXTS[language].found({ musicApp })`. The iOS boppin app reads it from `Texts` in BoppinKit,
where each text for `ios` gets a line by hand, except a refusal's: `Texts.says` picks it by code,
and a new refusal code the app should know gets a line in its `refusalValues`. In the String
Catalog a value is `%1$@`, `%2$@`, numbered as that text's comment there says: in the order of the
value names, sorted. The Android boppin app reads a text from its string resources, as
`stringResource(R.string.pasteBoxPlaceholder)`, or with values as
`stringResource(R.string.openIn, musicApp)`: there a value is `%1$s`, `%2$s`, numbered as in the String
Catalog and named in the comment above the text. English is written to `values/`, the resources Android
falls back to, German to `values-de/`. Both boppin apps take the language the system picks: German when
the device's order, or the boppin app's own language setting, puts it before English, English otherwise.
Android's per-app language setting offers the languages in `android/app/src/main/res/xml/locales_config.xml`.
`mise run check`
writes the texts again and fails if that changed one, and fails on a text missing in one language
or a value named in only one.

A refusal is thrown as a code and the values its text needs, `refused("isrcNotFound", { isrc })`,
never as a sentence: each code in `libs/paste/src/refusals.ts` is the name of its text, and a code
without one fails the typecheck. For the browser, the Worker writes the text, and what to paste instead
after it, in the reader's language where it answers (`worker/src/refusal-text.ts`). The app endpoints
answer the code, its values, whether trying again can help and the source music apps to paste from
instead, with no text (`refusalAnswer` in `worker/src/app-endpoints.ts`): the boppin app holds the texts.

## Pull requests

`main` takes squash merges only, and the PR's title becomes the commit's title, with no body. That
title decides releases: the boppin apps' release workflows
([#52](https://github.com/IIxauII/boppin/issues/52)) are to read its type, so it is typed as
`<type>(<scope>): <what changes>`, the scope optional.

- `feat:` releases a new middle number of each boppin app the PR changes; `fix:` and `perf:` a new
  last number. A revert that should release is titled `fix:`.
- `chore:`, `refactor:`, `docs:`, `test:`, `ci:`, `build:`, `style:` and `revert:` release
  nothing; their change ships with the next release.
- No `!` after the type: only the owner raises a boppin app's first number, by a release run
  started by hand.

The required check "PR title is typed" refuses any other title and says what to fix; it runs again
when the title is edited. Its rule is `tools/pr-title.ts`, tested in `mise run check`.

The required check "Checks" runs on every PR: `mise run check` when `mise run --affected` finds any project
affected, and beside it `mise run page-checks` when it finds the website affected. It passes with
that work skipped when not.

The required check "iOS Build" runs on every PR: it compiles the iOS boppin app and runs its unit
tests on GitHub's Mac runners when the PR affects it, and passes with that work skipped when not.

The required check "Android Build" runs on every PR: it runs the Android boppin app's unit tests and
compiles it and its UI tests on GitHub's Linux runner, with no emulator, when the PR affects it,
and passes with that work skipped when not. The workflow runs on `main` as well, after a merge that
affects the app: the Gradle cache that run saves is the one every PR's run reads.

Whether a PR affects a boppin app is `.github/app-affected.sh`'s to say, by path, for that app's Build,
Screens and Devices workflows alike: the app's folder, the saved answers and rule cases its tests read,
what its Screens run runs from `tools/`, and its own workflow files. A text or a mark reaches an app as
a file a script writes into the app's folder, so a change to the texts files that the app doesn't show
starts nothing of the app's. The account runs five Mac jobs at once and every PR's iOS Build waits for
one of them: asked by mise's graph, an Android text or an edit to an Android workflow started the iOS
jobs too, and PRs that changed no iOS file took a third of the Mac minutes.

A Markdown file affects nothing, even beside code: a PR that changes only Markdown passes these
checks with no work done, and one that also changes code runs what that code affects. The rule is
`[monorepo].affected_ignore` in the root `mise.toml`, so it needs mise 2026.12.1 or newer (`min_version`
there; `mise self-update`). Markdown in `website/public/` and in the folders of `ios/` and `android/`
still selects its project, since every file there ships. The Checks and deploy workflows' `affected`
steps ask mise through `.github/affected.sh`.

The `screens` label on a PR starts the Screens workflow of each boppin app the PR affects, and boots
no simulator or emulator for an app it doesn't. The Android Screens workflow takes the Android boppin
app's screens light and dark on an emulator on GitHub's Linux runner, with a recording, and compares
them with the references `android/references.txt` names, as iOS Screens does below. See "Screens" in
`android/CLAUDE.md`.

The `devices` label works the same way for the Devices workflows. Android Devices runs the Android
boppin app's UI tests on Android 8, the oldest Android it takes, every night on `main` too, with
screenshots to look at and nothing compared; the Android release's gate (#52) can call it with the
commit to test. See "Devices" in `android/CLAUDE.md`.

The iOS Screens workflow takes the iOS boppin app's screens light, then dark, in one job on one
simulator, with a recording and an accessibility audit of each screen, and compares them with the references
`ios/references.txt` names on the `screenshots` branch. A screen that differs, or an
audit issue that isn't a listed false alarm, fails it. On a commit that only names its parent's
pictures as the new references in `ios/references.txt`, it boots no simulator and compares the
pictures the parent's run took. See "Screens" in `ios/CLAUDE.md`.

Every night on `main`, the iOS Screens workflow runs what no PR waits for: the screens at the largest
text size, and the UI tests that leave the boppin app for Safari, audited and saved to the run with
nothing compared. The iOS Devices workflow follows it: the UI tests on the newest iOS on a small
iPhone and an iPad, each screen audited for clipped text, with screenshots to look at and nothing compared. The `screens-nightly` and
`devices` labels start them on a PR. No test runs on iOS 26, the oldest iOS the boppin app takes. See
"Screens" and "Devices" in `ios/CLAUDE.md`.

The iOS Live Test workflow follows them, and a PR that changes the live test starts it too: on the
simulator, Safari shares "Blade Runner Blues" to the Share entry, boppin.de makes the short link, and
the boppin app opens it and shows the Bop page. It talks to boppin.de itself and needs no secret. See
"Live test" in `ios/CLAUDE.md`.

None of these nightly runs stands before a merge or a release: a failed one is fixed in a PR of its own.

## Release the iOS app

Every merge to `main` runs the iOS Release workflow (`ios-release.yml`). Runs queue as in the
deploy. Its first job, `version`, asks semantic-release, in a dry run over the newest `main`, whether a
`feat:`, `fix:` or `perf:` merge touched `ios/` since the last `ios-v` tag, and names the version; the
run's summary shows the answer, the build number and semantic-release's log. The job is
`release-version.yml`, which Android Release calls too. With a version, `app-review` reads the
submission switch and writes the notes for Apple's reviewer (both below), and the run then goes on to
TestFlight, where the owner is the only internal tester:

1. `build`, with no key in reach: BoppinKit's unit tests, then `xcodebuild archive` with the version
   and build number on the command line, signed ad hoc for no team so the entitlements stay. A failure
   ends the run before anything is signed. Nothing else stands before the upload (owner's decision,
   10 Dec 2026): iOS Devices and iOS Live Test, which #121 ran before every upload, run every
   night on `main` instead. A TestFlight build can so hold a fault only a small iPhone, an iPad or the
   live site shows, until the night's run finds it.
2. `upload`, the only job in the `app-store` environment, on a fresh runner: signs with the distribution
   certificate and the App Store profiles (`xcodebuild -exportArchive`, `ios/fastlane/ExportOptions.plist`;
   see "Sign the iOS app"), then fastlane (`ios/fastlane/Fastfile`, locked in `ios/Gemfile.lock`) sends
   the build to TestFlight with the App Manager key, with no notes for testers, and waits until Apple has
   processed it. It then writes to the run's summary the languages App Store Connect read in the build,
   the list the App Store shows, and warns when English or German is missing. Once the owner has switched
   submission on, the same job then submits the build to App Review (see "Submit to App Review").
3. `tag`, with no store key and only write access to the repo: tags the commit `ios-v<version>`. A
   refused upload or submission leaves no tag, so the next run counts everything since the last one again.

- A step Apple wants done by hand, such as making the internal testing group, stops `upload` before
  anything is sent, and the run's summary names it.
- To try a failed release again, re-run all jobs, never the failed ones alone: a re-run of `upload`
  alone sends the same build number, which Apple refuses once it has taken it.
- The rules are in `.github/release.config.mjs`, one file for both boppin apps. semantic-release reads
  only the config in the folder it runs in, so `ios/release.config.mjs` passes them on.
  `ios/package.json` is no Node project: it names the app's folder and its tags for
  semantic-release-monorepo.
- The seed tag `ios-v0.0.0` keeps versions at `0.x.y` until the owner raises the first number by
  hand: `gh workflow run ios-release.yml -f version=1.0.0`. A version by hand must be higher than
  the last tag.
- The build number is the run number × 100 + the attempt, so the workflow file keeps its name:
  a renamed file starts its run count again.
- A releasing run's summary also shows the notes for Apple's reviewer: the titles of the `feat:`
  merges that touch `ios/` since the version on the App Store, or since the seed tag before there is
  one. Tags can't say which version is public, since a version replaced in review keeps its tag, so the
  run asks Apple's public lookup (`itunes.apple.com/lookup?bundleId=…`), which needs no key. It can lag
  about a day behind a release; until then the list also holds that release's features. When the
  lookup fails, or names a version with no `ios-v` tag, the run warns and the list starts at the seed tag.

### Submit to App Review

Off until the owner switches it on, and then every releasing run submits its build after TestFlight.
The switch is the repository variable `IOS_SUBMISSION`, `on` or `off` (unset is off); the run's
summary says which it read. Switching on goes with the run that sets `1.0.0`: with the switch on,
a `0.x.y` version still goes to TestFlight only, and the run warns.

```
gh variable set IOS_SUBMISSION --body on -R IIxauII/boppin
gh workflow run ios-release.yml -R IIxauII/boppin -f version=1.0.0
```

Switch it off with `--body off`. Before the first submission, the owner fills in once in App Store
Connect what the release doesn't send: the App Review contact, App Privacy, the age rating, the content
rights, the price and the countries. A submission that lacks one fails, and the fastlane log names it.

With the switch on, `upload` goes on after TestFlight (the `review` lane in `ios/fastlane/Fastfile`):

- The same build, under its version, set to Apple's manual release: once Apple approves it, the owner
  releases it by hand in App Store Connect.
- The listing goes with it: the texts from `ios/fastlane/metadata/`, release notes included (Apple takes
  none for the first version), and the images at `listing/<sha>/app-store/` on the `screenshots`
  branch, the commit `tools/listing/images.txt` names, fetched before any key is read. The images
  replace the ones the version had in each language.
- The notes for Apple's reviewer above go in App Review's notes; the contact stays as the owner set it.
- A merge that lands while a version is waiting for review or in review, or while Apple's rejection of
  it awaits an answer, withdraws that version's submission, and fastlane gives it the new number and
  build and submits it again, so review starts over. The same for a version Apple approved and the
  owner hasn't released; if Apple refuses that, or the version stays approved, the run stops and its
  summary says to remove it from review by hand. A replaced version keeps its tag and never becomes public.
- Afterwards it checks that the version is waiting for or in review with this build and manual
  release, and says so in the run's summary.

### Store listing images

The App Store shows four images in each language, one poster strip with a record running across the
first three: the share sheet and the chat are drawn, the Bop page and Song search are the iOS
Screens run's `ios-listing-*` pictures from the references `ios/references.txt` names. A set is 16
images: two languages, Apple's two iPhone sizes (1320 x 2868 and 1206 x 2622), four each. Their
headlines and the chat's reply are texts for `listing` in `libs/texts/`. `tools/listing/poster.ts`
lays each image out as HTML and `tools/listing/make.ts` takes it in Chromium. The live set is on the
`screenshots` branch at `listing/<commit sha>/`, and `tools/listing/images.txt` names that commit.

Make a new set when a shown screen, a headline or the layout changes, from a commit with nothing
uncommitted (needs Chromium: `mise run browsers`):

```
mise run //tools:listing out
```

It writes `out/listing/<commit sha>/app-store/<locale>/<number>-<width>x<height>.png`, or with
uncommitted changes `out/listing/uncommitted/…`, to look at and never to push. Look at every
image, add each under the same path on the `screenshots` branch (its `CLAUDE.md` says how; name the
commit `Listing images of <commit sha>`), put `<commit sha>` as the one line of
`tools/listing/images.txt`, and link every image in the PR for the owner to look at.

### Sign the iOS app

The release signs with an Apple Distribution certificate and an App Store profile each for the boppin app
(`boppin`), the Share entry (`boppin.share`), Share boppin link (`boppin.share-link`) and Open in boppin
(`boppin.open`), stored in the `app-store` environment. Not Apple's cloud
signing: Apple refused it to the App Manager key, it needs an Admin key, and a leaked Admin key controls the whole
App Store Connect team (#119).
The certificate and its profiles last a year. Thirty days before they end, a release warns in its summary;
after, it fails at signing. The owner makes them, once and then each year, on any machine with `openssl` and
`gh`:

1. A key and a signing request: `openssl req -new -newkey rsa:2048 -nodes -keyout distribution.key
   -out distribution.csr -subj "/CN=boppin release"`.
2. In the developer portal, Certificates › + › Apple Distribution, upload `distribution.csr` and download
   `distribution.cer`.
3. The certificate with its key, under a password you choose:
   `openssl x509 -inform DER -in distribution.cer -out distribution.pem`, then
   `openssl pkcs12 -export -inkey distribution.key -in distribution.pem -out distribution.p12
   -keypbe PBE-SHA1-3DES -certpbe PBE-SHA1-3DES -macalg sha1` (the older algorithms macOS's keychain reads).
4. Identifiers: the App IDs `boppin`, with Associated Domains on, `boppin.share`, `boppin.share-link` and
   `boppin.open`. Only
   then Profiles › + › App Store Connect, once per App ID, with the new certificate: a profile holds the App ID's
   capabilities as they were when it was made. Download each.
5. Store them, each file as one line of base64 (`gh secret set` asks for the password):
   `openssl base64 -A -in distribution.p12 | gh secret set APPLE_DISTRIBUTION_CERTIFICATE -R IIxauII/boppin -e app-store`,
   `gh secret set APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD -R IIxauII/boppin -e app-store`, and each downloaded
   `.mobileprovision` with the certificate's command, as `APP_STORE_PROFILE_APP`, `APP_STORE_PROFILE_SHARE`,
   `APP_STORE_PROFILE_SHARE_LINK` and `APP_STORE_PROFILE_OPEN`.
6. Keep `distribution.p12` and its password in the password manager, delete the other files, and revoke the
   old certificate once a release has signed with the new one.

The upload job matches each profile to its bundle by the app ID inside it, and fails naming the secret when one
is missing, can't be read, is for another app ID, lists devices, lacks Associated Domains, was made with another
certificate or has expired. It removes the certificate and the profiles right after signing, before fastlane runs.

## Release the Android app

Every merge to `main` runs the Android Release workflow (`android-release.yml`), in a queue of its own
beside iOS's. Nothing is built or uploaded yet: its one job is the `version` job iOS's release calls
(`release-version.yml`), over `android/` and the `android-v` tags, and the run's summary says whether the
merge releases Android, and as which version and build number.

- The rules are iOS's, from the same file: `android/release.config.mjs` passes on
  `.github/release.config.mjs`, and `android/package.json`, no Node project, names the app's folder and
  its tags.
- The seed tag `android-v0.0.0` keeps versions at `0.x.y` until the owner raises the first number by
  hand: `gh workflow run android-release.yml -f version=1.0.0`. A version by hand must be higher than
  the last tag. No run tags a commit yet, so every run counts from the seed tag.
- The build number, Play's version code, is the run number × 100 + the attempt, so the workflow file
  keeps its name: a renamed file starts its run count again.

## Deploy

A merge to `main` deploys when it changes something that reaches boppin.de: the Worker, the
website, a library they use, or a file in no folder of its own, such as the root's mise and Node
files or the deploy workflow. Markdown deploys nothing, unless it is in `website/public/`,
where every file ships. The workflow compares the newest `main` with the commit of its last
successful run, so a merge that waited behind a running deploy is never skipped, and its log shows
mise's reasons
(`--affected-explain`). Then it runs the checks and page checks, applies new D1 migrations, and
deploys the newest `main`, on a re-run too. To redeploy `main` without a merge, whatever changed:
`gh workflow run deploy.yml`.

Its last step is the smoke check (`mise run //tools:smoke-check`): three GETs to boppin.de, asked
again for about a minute, that fail the run unless the landing page has the paste form,
`/api/v1/music-apps` names this checkout's music apps, and a static file comes with its `_headers`
line. It pastes nothing, so no look starts. A failed smoke check rolls nothing back: the deploy is
live, and the run's error says what boppin.de answered.

The workflow's Cloudflare credentials are secrets in the `production` environment, which only
`main` can use.

A finder, source music app or ISRC source missing a Worker secret it needs is switched off.

## Check the live site

Run from the commit that is live: the checks expect one button per music app in this checkout's
`libs/catalog/src/catalog.ts`.

```sh
mise run //tools:smoke-check
python3 tools/live-checks.py https://boppin.de '<spotify link>' '<apple music link>' '<deezer link>'
mise run //tools:browser-checks https://boppin.de '<song link>' out/screenshots
```

The first is the deploy's smoke check: GETs only. The other two are the Site checks: they paste, so
they start looks and ask music apps. A link pasted again reuses its bop.

The Site Checks workflow (`live-checks.yml`, its file's name kept for its runs) runs both from a GitHub runner once a day, with the song the Worker's tests
paste. To start it by hand, with those links or your own:

```sh
gh workflow run live-checks.yml
gh workflow run live-checks.yml -f spotify='…' -f apple='…' -f deezer='…' -f browser_link='…'
```

boppin.de's bot challenge answers a script with 403, so each check asks as a browser would: curl
with a browser's user agent, Chromium without "Headless" in its name. Node's own requests are
refused whatever they send.

## More

- Screenshots: on the [`screenshots` branch](https://github.com/IIxauII/boppin/tree/screenshots/screenshots), one folder per
  commit. Its `CLAUDE.md` says how to add and link more.
