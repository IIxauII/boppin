# Release pipelines: from CI in a public repo to the App Store and Google Play

Research for [#6](https://github.com/IIxauII/boppin/issues/6), part of the map in
[#2](https://github.com/IIxauII/boppin/issues/2). Every source below was read on **2026-11-30**.
Tools, prices and runner images change: re-check the linked page before relying on a number.

"Measured" means read from the primary source or from a real run on that date. "Inferred" means
reasoned from those sources and not yet tried; the release pipeline prototype should try it.

## Answer in short

- **Cost**: standard GitHub-hosted runners, macOS included, are free and unlimited for a public
  repository. The pipeline costs runner minutes nothing on either platform.
- **iOS, recommended**: GitHub Actions on the standard macOS runner, driven by **fastlane**
  (`build_app`, `upload_to_testflight`, `deliver`), logging in with one App Store Connect API key.
  fastlane is the only actively maintained tool here that also pushes App Store listing text and
  screenshots from files in the repo. **Runner-up**: Xcode Cloud for build, signing and TestFlight.
- **Android, recommended**: GitHub Actions on Linux. Gradle builds and signs the bundle with an
  upload key, login to Google is keyless (Workload Identity Federation), and fastlane **`supply`**
  uploads the bundle and the listing. **Runner-up**: Gradle Play Publisher.
- **Signing**: on iOS no certificate has to live in the repo's secrets if Xcode's cloud signing
  works with the API key; that leg is the least proven and the prototype must prove it. On Android
  only an upload key is stored, and Google can reset it; the real app signing key stays with Google.
- **Public repo**: release jobs run only from `main` by manual dispatch (or a tag), take their
  secrets from a GitHub environment, and never run on pull requests. Fork pull requests get no
  secrets at all.
- **Beside the Worker**: the Worker keeps deploying on every merge. Store releases cannot follow
  that rhythm (review, version numbers, test tracks), so they are started by hand.

## What a public repo gets from GitHub

| Fact | Value | Source |
| --- | --- | --- |
| Standard runners on public repos | "free and unlimited" | [GitHub-hosted runners reference](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) |
| Standard macOS runner (public and private) | 3-core M1, 7 GB RAM, 14 GB disk, arm64; labels `macos-latest`, `macos-26`, `macos-15`, `xcode-27` | same page |
| Standard Linux runner on public repos | 4 cores, 16 GB RAM | same page |
| macOS price where it is billed (private repos) | USD 0.062 per minute; Linux 2-core USD 0.006 | [Actions runner pricing](https://docs.github.com/en/billing/reference/actions-runner-pricing) |
| Larger runners (`macos-26-xlarge`, …) | "Larger runners are not free for public repositories" | same page, and [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) |

Runner images, from [actions/runner-images](https://github.com/actions/runner-images/blob/main/README.md):

- `macos-latest` and `macos-26` are macOS 26 on arm64. The image has Xcode 26.0.1 to 26.6 (default
  26.6), **fastlane 2.242.0**, Ruby 3.4.13, Bundler 4.1.0 and Java 21
  ([macos-26-arm64 readme](https://github.com/actions/runner-images/blob/main/images/macos/macos-26-arm64-Readme.md), image 20261123).
- `xcode-27` is its own image: macOS 27.0.1 with Xcode 27.0, 27.1 (default) and 27.2, and the same
  fastlane and Ruby ([xcode-27-arm64 readme](https://github.com/actions/runner-images/blob/main/images/macos/xcode-27-arm64-Readme.md)).
- `ubuntu-latest` is Ubuntu 26.04 with Java 25 (default), 21 and 17, Gradle 9.9.2, the Android SDK
  (`ANDROID_HOME` set, build-tools 34 to 37, platforms 34 to 37.2) and Ruby 3.3.8; fastlane is not
  preinstalled ([Ubuntu 26.04 readme](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2604-Readme.md)).
- Policy: one major Xcode per macOS image, all its minor versions, the previous patch replaced when
  a new one ships; at most two GA images and one beta at a time; images rebuilt weekly.

Apple's side of the Xcode version: since 2026-04-28 uploads "must be built with Xcode 26 or later
using an SDK for iOS 26", and no Xcode 27 date is announced
([Upcoming requirements](https://developer.apple.com/news/upcoming-requirements/)). Inferred: the
yearly chore is one line, the runner label or Xcode path, when Apple raises the floor.

**Build time.** No primary source gives a number for a small app. One measured sample: the public
[mastodon/mastodon-ios](https://github.com/mastodon/mastodon-ios/blob/develop/.github/workflows/deploy-appstore.yml)
"Deploy App Store" workflow (fastlane with `match`, on the `xcode-27` standard runner) took 11 to
16 minutes per successful run over its last six runs (2026-10-23 to 2026-11-24); in the one run
looked at step by step, 15 of the 16 minutes were the fastlane step. That app is much larger than boppin's will be. Inferred for boppin: 5 to 10
minutes for an iOS build and upload, 3 to 6 minutes for Android on Linux.

## iOS

### What Apple offers today

- **App Store Connect API key**: a `.p8` private key plus key ID and issuer ID. It can be
  downloaded once, and revoking is permanent
  ([Creating API keys](https://developer.apple.com/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api),
  [Revoking API keys](https://developer.apple.com/documentation/appstoreconnectapi/revoking-api-keys)).
  Team keys carry a role and "can access all apps, regardless of their role". Individual keys
  "aren't able to use Provisioning endpoints". Apple documents no keyless or federated login: the
  only credential is a token signed with the `.p8`. So on iOS one long-lived secret always exists.
- **`xcodebuild` with the key**: `-allowProvisioningUpdates` with `-authenticationKeyPath`,
  `-authenticationKeyID` and `-authenticationKeyIssuerID` lets `xcodebuild` talk to the developer
  site with no Apple ID signed in to Xcode. "For automatically signed targets, xcodebuild will
  create and update profiles, app IDs, and certificates"
  ([xcodebuild man page, a mirror](https://keith.github.io/xcode-man-pages/xcodebuild.1.html), quoted by
  Apple's DTS in [forum thread 764554](https://developer.apple.com/forums/thread/764554)).
- **Cloud signing**: since Xcode 13, "certificates and private keys can now be securely stored in
  the cloud, where the signing operation now takes place". Admin and Account Holder can cloud sign
  by default; a Developer needs "Access to Cloud Managed Distribution Certificate"
  ([WWDC21 session 10204](https://developer.apple.com/videos/play/wwdc2021/10204/)). Apple rotates
  the certificate itself, creating a new one 90 days before expiry
  ([Cloud-managed certificates](https://developer.apple.com/help/account/certificates/cloud-managed-certificates)).
- **Upload**: Apple lists Xcode, `altool`, Transporter and, newer, the API itself
  (`POST /v1/buildUploads`) as ways to upload a build
  ([Upload builds](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds),
  [Build uploads](https://developer.apple.com/documentation/appstoreconnectapi/build-uploads)).
  `altool` is alive for uploads: `--upload-package` and `--validate-app` with `--api-key` and
  `--api-issuer`, reading `AuthKey_<id>.p8` from `./private_keys`, `~/.appstoreconnect/private_keys`
  or `API_PRIVATE_KEYS_DIR` ([altool man page](https://keith.github.io/xcode-man-pages/altool.1.html),
  history dated 2025-06-23). `notarytool` is for notarizing Mac software distributed outside the
  store; an iOS app never needs it. `-exportArchive` takes an options plist whose `method` is now
  `app-store-connect` (`app-store` is deprecated;
  [forum thread 773749](https://developer.apple.com/forums/thread/773749), DTS quoting `xcodebuild -help`).
- **TestFlight, then release**: internal testers (up to 100 App Store Connect users) get a build
  once it has processed. For external testers "a review is required only for the first build".
  A build can be tested for 90 days
  ([TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)).
  The App Store release is a version with that build attached, submitted to App Review.
  Setting `ITSAppUsesNonExemptEncryption` to `NO` in the Info.plist skips the export-compliance
  questions on each submission; HTTPS through the system is the exempt case
  ([Complying with encryption export regulations](https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations)).
- **Not from CI**: the app record must exist in App Store Connect before the first upload
  ([Upload builds](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds)),
  and fastlane's `produce`, which would create it, has no API key support
  ([fastlane: App Store Connect API](https://docs.fastlane.tools/app-store-connect-api/)).

### Signing without a person at a Mac

| Way | What is stored as a secret | Yearly work | Risk |
| --- | --- | --- | --- |
| **Cloud signing**: automatic signing, API key passed to `xcodebuild` | the API key only | none: Apple rotates the certificate | Least proven in CI, see below. Reports say the key must be an Admin key. |
| **Certificate and profiles as secrets**: GitHub's own recipe, a temporary keychain on the runner | `.p12` (Base64), its password, one profile per target, plus the API key for upload | new certificate and profiles each year, by browser and `openssl`, then `gh secret set` | A leaked `.p12` signs as the team until revoked. The profiles must be redone when a capability or target is added. |
| **fastlane `match`** | passphrase, access to the storage, plus the API key | one run to renew | Needs encrypted storage outside this repo: "a private (!) Git repo", Google Cloud Storage or S3. |
| **Xcode Cloud** | nothing in GitHub | none | A second CI system, see its section. |

Sources: [GitHub: sign Xcode applications](https://docs.github.com/en/actions/how-tos/deploy/deploy-to-third-party-platforms/sign-xcode-applications),
[fastlane match](https://docs.fastlane.tools/actions/match/),
[Apple: certificates](https://developer.apple.com/support/certificates/) ("Only the Account Holder
or Admin role can create distribution certificates"; an expired or revoked distribution certificate
leaves live App Store apps untouched and only blocks new uploads).

**What is unproven about cloud signing in CI** (all from developer reports, none from Apple docs):

- On a fresh runner the archive step wants a development identity, so automatic signing asks Apple
  for a new development certificate on every run, and they pile up in the account
  ([write-up](https://dev.to/macbuildcloud/why-your-ci-keeps-creating-ios-certificates-and-how-to-stop-it-278e)).
  The usual answer is an unsigned archive (`CODE_SIGNING_ALLOWED=NO`) and signing only at
  `-exportArchive`.
- An unsigned archive can lose entitlements: a
  [forum thread](https://developer.apple.com/forums/thread/772372) shows associated domains missing
  from a build archived that way, with no fix from Apple in the thread. boppin's app will carry
  entitlements (links that open the app, a share extension), so this matters.
- In [forum thread 764554](https://developer.apple.com/forums/thread/764554) the key flags fixed the
  archive on Xcode 16, but exporting still failed with "no profile found" until the project had
  been opened once in Xcode on that machine.
- Reports say an App Manager key was not enough for cloud signing and an Admin key was needed
  (same write-up). This is not confirmed against Apple's
  [role table](https://developer.apple.com/help/account/access/roles/).

So: cloud signing is the least to maintain if it works for an app with an extension, and the
prototype is where to find out. The fallback that is fully documented by GitHub and Apple is the
certificate and profiles as secrets.

### Tool by tool

**`xcodebuild` plus `altool`, nothing else.** No third-party code in the release job. Covers
build, sign and upload. It pushes no listing text or screenshots and submits nothing for review:
that stays in App Store Connect by hand, or needs own scripts against the API. Expects no
directory layout.

**fastlane.** Alive: 2.242.0 on 2026-11-16, eight releases between 2026-08-12 and that date, the
last commit on 2026-11-30 ([releases](https://github.com/fastlane/fastlane/releases)). Half of the
last 100 commits are by one maintainer, so it is active but thinly staffed. It is preinstalled on
the macOS images; a `Gemfile.lock` still pins what a release run uses.

- `build_app` (gym) builds and exports; extra `xcodebuild` flags pass through `xcargs`.
- `upload_to_testflight` (pilot): the API key is "the preferred authentication method";
  `skip_waiting_for_build_processing` ends the job without waiting
  ([pilot](https://docs.fastlane.tools/actions/pilot/)).
- `upload_to_app_store` (deliver) "uploads screenshots, App Preview videos, metadata and binaries",
  with `submit_for_review`, `automatic_release` and `phased_release`; `fastlane deliver init`
  and `download_metadata` pull the current listing into files
  ([deliver](https://docs.fastlane.tools/actions/deliver/)).
- With an API key: pilot, deliver, sigh, cert, match and precheck work (precheck not for in-app
  purchases); `produce` and `pem` do not
  ([App Store Connect API](https://docs.fastlane.tools/app-store-connect-api/)).
- fastlane's own GitHub Actions page shows `setup_ci`, which "creates a temporary keychain.
  Without this, the build could freeze and never finish"
  ([GitHub Actions integration](https://docs.fastlane.tools/best-practices/continuous-integration/github/)).

Layout deliver expects (paths can be moved with `metadata_path` and `screenshots_path`):

```
fastlane/
  Fastfile  Appfile  Deliverfile
  metadata/
    copyright.txt  primary_category.txt  secondary_category.txt
    review_information/   first_name.txt last_name.txt phone_number.txt email_address.txt notes.txt …
    default/              fallback for every language
    en-US/                name.txt subtitle.txt description.txt keywords.txt release_notes.txt
                          promotional_text.txt privacy_url.txt support_url.txt marketing_url.txt
  screenshots/
    en-US/                *.png, the device type is detected from the image resolution
```

`review_information` holds a name, phone number and e-mail address: in a public repo those are
passed as options from secrets, not committed.

One thing to watch: Apple has deprecated the screenshot-set resources of the API in favour of the
App Asset Library ("This resource is deprecated. Use the App Asset Library and placements
instead", [App screenshot sets](https://developer.apple.com/documentation/appstoreconnectapi/app-screenshot-sets),
[App Asset Library](https://developer.apple.com/documentation/appstoreconnectapi/app-asset-library)).
No removal date is given. fastlane's code still uses the set-based resources; open pull requests
are adding Asset Library support ([#30442](https://github.com/fastlane/fastlane/pull/30442)).
Screenshot upload through `deliver` works today on a deprecated API.

**Xcode Cloud.** 25 compute hours a month are included in the Apple Developer Program; 100 hours
are USD 49.99 a month ([Xcode Cloud](https://developer.apple.com/xcode-cloud/)). It works with
GitHub, signs by itself, and delivers to TestFlight and to App Store Connect ready for review;
submitting for review stays a manual step
([distribution workflow](https://developer.apple.com/documentation/xcode/creating-a-workflow-that-builds-your-app-for-distribution)).
Start conditions: branch, pull request, tag, schedule, manual, each narrowed to files or folders
([start conditions](https://developer.apple.com/documentation/xcode/configuring-start-conditions)).

- "You need to use Xcode to initially configure your project or workspace to use Xcode Cloud", so
  setup needs a Mac once. After that workflows are edited in Xcode or App Store Connect.
- The workflow is not a file in the repo. Only `ci_scripts/ci_post_clone.sh`,
  `ci_pre_xcodebuild.sh` and `ci_post_xcodebuild.sh`, beside the Xcode project, live in git
  ([custom build scripts](https://developer.apple.com/documentation/xcode/writing-custom-build-scripts)).
- It pushes no listing text or screenshots.
- Apple's docs do not say whether pull requests from forks start builds.
- No Apple credential sits in GitHub at all, which is the strongest answer to the public-repo worry.

**App Store Connect CLI (`asc`).** A third-party Go binary, MIT, very active (release 7.9.0 on
2026-11-30), covering upload, TestFlight, metadata (`asc metadata init` and `apply --dir`),
screenshots and submission ([repository](https://github.com/rorkai/App-Store-Connect-CLI)).
Young and fast-moving, so not recommended as the base, but the place to look if fastlane falls
behind the App Asset Library change.

### Comparison for one developer

| | fastlane on Actions | `xcodebuild` + `altool` on Actions | Xcode Cloud |
| --- | --- | --- | --- |
| Pipeline lives in the repo | yes | yes | no |
| Needs a Mac to set up | no | no | yes, once |
| Apple secret in GitHub | API key (and maybe a certificate) | the same | none |
| Listing text and screenshots from files | yes | no | no |
| Submit for review from CI | yes | no | no |
| Things that age | Gemfile, runner label, API changes Apple makes | runner label, own scripts | Xcode version setting |
| Cost for a public repo | none | none | none within 25 hours a month |

## Android

### What Google offers today

- **Play App Signing**: "By default, when you upload your app bundle, your app is automatically
  enrolled" with a Google-generated app signing key. The developer holds only an **upload key**.
  "If you lose your upload key or suspect that it was compromised, you are not locked out of your
  app": a reset is requested in Play Console with a new certificate
  ([Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756?hl=en),
  [Sign your app](https://developer.android.com/studio/publish/app-signing)). The Android docs
  show how to keep the signing config out of the build files (`keystore.properties`, which a CI job
  writes from secrets).
- **Play Developer API**: changes go through an edit (insert, change, commit). It can upload
  bundles, assign them to tracks, write release notes and update store listings and their images.
  "You can only use this API to make changes to an existing app (that has at least one APK
  uploaded)" ([Edits](https://developers.google.com/android-publisher/edits),
  [Tracks](https://developers.google.com/android-publisher/tracks)). Release statuses are `draft`,
  `inProgress` (staged, with `userFraction`), `halted` and `completed`.
- **API access**: a service account, invited as a user in Play Console with per-app permissions.
  "You no longer need to link your developer account to a Google Cloud Project", but the service
  account itself still lives in a Google Cloud project with the Play Developer API enabled
  ([Getting started](https://developers.google.com/android-publisher/getting_started)).
- **Keyless login**: Workload Identity Federation exchanges the job's GitHub OIDC token for
  short-lived Google credentials. It "is recommended over Service Account Keys as it obviates the
  need to export a long-lived credential"
  ([google-github-actions/auth](https://github.com/google-github-actions/auth), v3). Play Console
  grants access to a service account's e-mail address, so the variant to use is "Workload Identity
  Federation through a Service Account" (inferred from the two pages together). The job needs
  `permissions: id-token: write`. The README's caution: "Always add an Attribute Condition to
  restrict entry into the Workload Identity Pool".
- **Test tracks, then production**: internal, closed, open, production. A personal developer
  account created after 2023-11-13 must first "run a closed test" with "a minimum of 12 testers who
  have been opted in continuously for at least 14 days", then apply for production access in Play
  Console ([testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)).
  Until then no tool can release to production.

### Tool by tool

**fastlane `supply`** (`upload_to_play_store`). Uploads bundles, metadata, screenshots and
changelogs; `track`, `track_promote_to`, `rollout` and `release_status: draft` cover the path from
internal to a staged production release. `json_key` accepts "Application Default, Workload
Identity, or Service Account" credentials ([supply](https://docs.fastlane.tools/actions/supply/)),
the setup guide has a Workload Identity Federation section
([Android setup](https://docs.fastlane.tools/getting-started/android/setup/)), and 2.242.0 lists
"[supply] accept Application Default Credentials from service account impersonation", so use that
version or newer. "You'll need to set up your app manually first by uploading at least one build".
Images "will replace the current images and screenshots on the play store listing, not add to them".

```
fastlane/metadata/android/
  en-US/
    title.txt  short_description.txt  full_description.txt  video.txt
    changelogs/   default.txt  <versionCode>.txt
    images/       icon.png  featureGraphic.png  tvBanner.png
                  phoneScreenshots/  sevenInchScreenshots/  tenInchScreenshots/  tvScreenshots/  wearScreenshots/
```

(Names from the docs and from [`supply.rb`](https://github.com/fastlane/fastlane/blob/master/supply/lib/supply.rb).
`fastlane supply init` downloads the current listing into this tree.)

**Gradle Play Publisher** (`com.github.triplet.play`). A Gradle plugin: `publishBundle`,
`promoteArtifact`, `publishListing`, `bootstrapListing`. Version 4.1.2 came out on 2026-11-12;
4.0.0 (2026-01) moved to Android Gradle Plugin 9 only. Its README states "Project status:
maintenance mode. Issues are ignored, but pull requests are not", and about half of its last 30
commits, which reach back to 2024-11, are by one person
([repository](https://github.com/Triple-T/gradle-play-publisher)). Login: a key file, the
`ANDROID_PUBLISHER_CREDENTIALS` variable, or `useApplicationDefaultCredentials = true` with an
optional `impersonateServiceAccount`, which is what keyless login produces. The first upload is by
hand here too.

```
app/src/main/play/
  contact-email.txt  contact-phone.txt  contact-website.txt  default-language.txt
  listings/en-US/
    title.txt  short-description.txt  full-description.txt  video-url.txt
    graphics/   icon/  feature-graphic/  phone-screenshots/  tablet-screenshots/  large-tablet-screenshots/
                (files named 1.png, 2.png …, uploaded in alphabetical order)
  release-notes/en-US/default.txt     or <track>.txt
```

**Gradle alone**, or a small upload action such as `r0adkll/upload-google-play` (v1.1.5,
2026-04). Builds, signs and uploads; no listing push. Not compared further.

### Comparison for one developer

| | Gradle + fastlane `supply` | Gradle Play Publisher |
| --- | --- | --- |
| Extra runtime in the job | Ruby and a Gemfile (already there for iOS) | none, a Gradle plugin |
| Keyless login | yes | yes, through Application Default Credentials |
| Listing text and screenshots from files | yes, `fastlane/metadata/android/` | yes, `<module>/src/main/play/` |
| Maintenance state | active, frequent releases | maintenance mode, issues ignored, one main author |
| What breaks it | Play API changes | Play API changes and each major Android Gradle Plugin |
| Same tool as iOS | yes | no |

## A public repo: keeping the keys safe

- **Fork pull requests**: "secrets are not passed to the runner when a workflow is triggered from a
  forked repository", the `GITHUB_TOKEN` is read-only, and first-time contributors need approval
  before workflows run; the setting can be raised to "Require approval for all external
  contributors" ([events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows),
  [Actions settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository)).
  The exception is `pull_request_target`, which runs with secrets: GitHub says to "avoid using this
  event if you need to build or run code from the pull request". Release workflows should have no
  pull request trigger of either kind.
- **Environments**: on public repos required reviewers, wait timers and environment secrets are
  available on the free plan. "Secrets stored in an environment are only available to workflow jobs
  that reference the environment", an environment can be limited to named branches and tags, and
  with a required reviewer "a job cannot access environment secrets until one of the required
  reviewers approves it"
  ([deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)).
  Store secrets belong in two environments (say `app-store` and `google-play`) limited to `main`,
  not in repository secrets, so a workflow on any other branch cannot read them.
- **Public logs**: "automatic redaction is not guaranteed", and "structured data can cause secret
  redaction within logs to fail … create individual secrets for each sensitive value"
  ([secure use](https://docs.github.com/en/actions/reference/security/secure-use)). So the key ID,
  issuer ID and `.p8` are three secrets, not one JSON, and a Google service-account JSON key is the
  shape of secret to avoid, which keyless login does. Identifiers that are not credentials (issuer
  ID, service-account e-mail) still go in secrets so they are masked, as `deploy.yml` does with the
  Cloudflare account ID. A keystore goes in as Base64 ("to store small binary blobs as secrets",
  [using secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)).
- **Third-party code**: pin every action to a full commit SHA (as `deploy.yml` does), pin gems
  with `Gemfile.lock`, and keep secrets in the `env` of the signing and upload steps only.
- **OIDC for Google**: restrict the provider to this repository and to the release environment.
  This repository was created on 2026-11-27, after GitHub's 2026-07-15 switch, so its default `sub`
  claim has the immutable form `repo:OWNER@OWNER-ID/REPO@REPO-ID:…`
  ([OIDC reference](https://docs.github.com/en/actions/reference/security/oidc)). Conditions are
  best written on the `repository_id`, `repository_owner_id` and `environment` claims, not on a
  hand-built `sub` string.
- **What a leak costs**: the Android upload key can be reset and cannot sign what users install.
  The Apple API key can be revoked at once; until then it can do whatever its role allows, across
  all apps of the team. Give it the lowest role that the chosen signing way works with.

## Beside the Worker's deploy

Today every push to `main` deploys the Worker, whatever changed. A store release cannot work that
way: each App Store version is reviewed, version and build numbers must rise, and Play has test
tracks before production.

| Trigger | Fits | Cost |
| --- | --- | --- |
| Merge to `main`, filtered to the app's folder | builds for the internal test tracks only | every merge that touches the app uses a runner and adds a build |
| Manual dispatch from `main`, with inputs | releases: choose platform, track, submit or not | one click or `gh workflow run`; the `tip` guard pattern in `deploy.yml` carries over |
| Tag push (`ios-v1.2.0`) | releases, with the tag as the record | a tag can point at any commit, so the job must check it is on `main` |

Recommended: pull requests build and test the app whose folder changed, with no secrets. Releases
start by manual dispatch on `main` behind the environment. Upload to the internal track on merge
can be added later if it earns its runner time.

Two things follow for the Worker:

- `deploy.yml` has no path filter, so an app-only merge redeploys the Worker. A `paths-ignore` for
  the app folders and listing files would stop that.
- The Worker changes in minutes; an app version stays on phones for months. Whatever the apps call
  on the Worker has to keep working for released app versions.

## Recommendation

### iOS

**Recommended: fastlane on GitHub Actions.**

1. Job on `macos-26` (later `xcode-27`), release environment, started by manual dispatch on `main`.
2. `bundle exec fastlane` with a committed `Gemfile.lock`: `build_app`, then `upload_to_testflight`.
   A second lane runs `deliver` to push listing text and screenshots and submit for review.
3. Login: one team API key as three environment secrets.
4. Signing: try cloud signing first (automatic signing with the key flags passed through
   `xcargs`). If the prototype cannot make it work for the app plus its share extension, store one
   distribution certificate and its profiles as environment secrets, following GitHub's recipe.
5. Build number from the run number, so nothing is committed back.

Why: it is free, lives in the repo next to `deploy.yml`, needs no Mac, and is the one maintained
tool that covers build, upload, listing and submission. Its costs are a Ruby toolchain and a
project with one very active maintainer.

**Runner-up: Xcode Cloud** for build, signing and TestFlight, with the listing kept by hand. It is
the least signing work and puts no Apple secret in GitHub. It loses because it needs a Mac to set
up, its workflow is not in the repo, it is a second CI beside Actions, and it pushes no listing.

### Android

**Recommended: Gradle plus fastlane `supply` on GitHub Actions.**

1. Job on `ubuntu-latest`, release environment, started by manual dispatch on `main`.
2. `./gradlew bundleRelease`, signed with the upload key written from environment secrets.
3. `google-github-actions/auth` with Workload Identity Federation through a service account: no
   Google key stored.
4. `supply` uploads the bundle to the internal track, promotes it later, and pushes the listing
   from `fastlane/metadata/android/`.
5. Version code from the run number.

Why: one tool and one Gemfile for both stores, an actively maintained uploader, and no stored
Google credential.

**Runner-up: Gradle Play Publisher** with the same keyless login. It needs no Ruby and keeps the
listing inside the Android module. It loses on its stated maintenance mode and because it would be
a second tool beside the one iOS needs anyway.

## Where this differs from the ticket's premise

- **The first release cannot come from CI.** Apple needs the app record created in App Store
  Connect; Google needs the first bundle uploaded in Play Console. CI takes over from the second
  upload.
- **Keyless login exists for Google only.** Apple has no equivalent; a `.p8` key is always stored.
- **Xcode Cloud is not a GitHub Actions option** and needs a Mac for its first setup.
- **Screenshot upload to the App Store sits on a deprecated API** since Apple introduced the App
  Asset Library; fastlane has not moved yet.
- **A new personal Play account cannot reach production** until a 14-day closed test with 12
  testers is done, whatever the pipeline.

## Open questions for later decisions

1. Is a Mac available at all? It decides whether Xcode Cloud is even possible and how the
   fallback certificate is first made.
2. Is an Admin-role Apple API key in this repo's secrets acceptable, if cloud signing needs one?
3. Is the Play developer account personal or an organization? It decides whether the closed test
   gates the first production release.
4. Where do listing files live: one `fastlane/` at the root for both apps, or one inside each
   app's folder?
5. Should the Worker's deploy skip app-only merges?
6. How long must the Worker keep serving older app versions?
7. A Google Cloud project is needed for the service account and the identity pool: who owns it?
