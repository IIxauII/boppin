# What happens when someone taps a boppin.de link with the app installed

Research for [#9](https://github.com/IIxauII/boppin/issues/9), feeding the decision in
[#13](https://github.com/IIxauII/boppin/issues/13). Everything here was read or fetched on
2026-11-30. Words like Receiver, Maker, Saved app, Auto-open and share page are the ones in
`GLOSSARY.md`.

"Claiming" means the app registers `boppin.de/s/<id>` with the operating system: Universal Links on
iOS, Android App Links on Android.

Each claim carries one label:

- **documented**: stated in the platform owner's own docs, or read in an app's published source code (the entry says which).
- **measured**: fetched or observed on 2026-11-30 with a plain GET.
- **reported**: said by a third party (a deep-link vendor, a news site, a user forum).
- **device check**: not settled by any of the above; needs a tap on a real phone.

## Short answer

1. Claiming changes nothing for a Receiver without the app: the link opens in the browser as today (documented, [A2], [G1]). It only affects people who installed the app, and the app exists for Makers, so the Receiver in question is a Maker receiving a friend's link.
2. For that person the result depends on the chat app, not on boppin. Chat apps that hand a tap to the system (iMessage, Signal, WhatsApp today, Telegram going by its source) open boppin's app. Chat apps that load the address in their own browser (Instagram, Messenger, often X and Discord) keep showing the web share page, as today.
3. The Worker would serve two small JSON files under `/.well-known/` on `boppin.de`, answered with 200, no redirect, to any client. Both platforms offer a public checker that says exactly why a fetch failed, so the zone's bot challenge can be tested before any app exists.
4. The app can be left out of chosen paths and query strings on iOS and on Android 15+, and a person can switch it off on both platforms. The system decides from the address alone: it cannot claim "only when no Saved app is set".
5. A claimed tap never reaches the browser, so the Saved app cookie is never read and the one-redirect Auto-open does not happen. The app would need its own Saved app and would forward into the music app itself, after being brought to the front.
6. Of the comparable services checked, Songlink/Odesli and Bitly claim nothing, Linktree claims only its admin paths, and the music apps claim their own links but keep an opt-out marker.

## 1. What a tap does, by chat app

The rule on both platforms: the system routes a link to the claiming app only when the app holding
the link hands the tap to the system.

- iOS opens the claiming app for links tapped in a browser, in a `WKWebView`, and for links an app passes to `UIApplication.open` (documented, [A2]). It does not for an address typed into the browser (documented, [A4]), for a link to the same domain tapped while browsing that domain in Safari (documented, [A2]), or after the person chose the browser for that domain (documented, [A4]).
- Android 12 and later send a web link to the app only if the app is verified for the host or the person approved it in settings; otherwise the default browser opens (documented, [G5]). On Android 11 and lower a link the app is not verified for shows a chooser instead (documented, [G1]). App Links need a device with Google services (documented, [G2]).
- A chat app that loads the address into its own web view never asks the system, so no claim can fire for that tap (documented for the mechanism, [A2], [G6]; reported per app below).
- Android apps that open links in a Custom Tab are advised to try a non-browser app first with `FLAG_ACTIVITY_REQUIRE_NON_BROWSER` (documented, [G6], [G7]). Whether a given chat app does is its own choice.

| Chat app | iOS, app installed and claiming | Android, app installed and claiming |
| --- | --- | --- |
| iMessage / Messages | Opens boppin's app. Documented mechanism [A2]; reported as always working [R1], [R3] | Not applicable |
| WhatsApp | Opens boppin's app today: links are handed to the system (reported, [R1], [R3]). An optional in-app browser for all chat links is in development for iPhone, with a setting; unreleased (reported, [R4], [R5]). Device check, and again if that ships | Opens boppin's app (reported, [R3]). Device check |
| Telegram | Tries the claiming app first, then falls back to its own browser (documented in source: `openUniversalUrl` calls `UIApplication.open` with `universalLinksOnly`, [S1]). One vendor lists Telegram as not working (reported, [R1]). The two disagree: device check | Tries a non-browser app first with `FLAG_ACTIVITY_REQUIRE_NON_BROWSER`, then its own browser (documented in source, [S2]). Device check |
| Signal | Hands the link to `UIApplication.shared.open`: opens boppin's app (documented in source, [S3]) | Fires a plain `ACTION_VIEW` intent: opens boppin's app (documented in source, [S4]) |
| Instagram | Stays in Instagram's browser and shows the web share page (reported, [R1], [R2], [R3]) | Stays in Instagram's browser (reported, [R2], [R3], [R6]) |
| Messenger | The tap opens Messenger's browser and shows the web share page; only a link tapped inside that page can open an app (reported, [R1]) | Reported the same for Facebook's browser ([R3], [R6]). Device check |
| Discord | In-app browser by default, with a setting to use the system browser (reported, [R7]). Device check | Custom Tab or in-app browser by setting; users report some links opening their native apps regardless (reported, [R7]). Device check |
| X | Varies by app version (reported, [R3]). Device check | Varies by app version (reported, [R3]). Device check |

Where the tap stays in a chat app's browser, the Receiver gets today's web share page. The Saved
app cookie read there is that browser's own: a Custom Tab shares the default browser's cookies
(documented, [G8]), a chat app's own web view does not. So already today a Saved app does not
follow a person from one chat app to the next.

## 2. What the Worker must serve

Both files are public by design: they name the app and its signing identity, nothing secret.

### iOS: `https://boppin.de/.well-known/apple-app-site-association`

- A JSON file with no extension, over HTTPS with a valid certificate and no redirects (documented, [A1]).
- It lists the app as `<Team ID>.<bundle ID>` under `applinks.details[].appIDs`, with a `components` array of patterns (documented, [A1], [A5]). The app carries the matching `applinks:boppin.de` entry in its Associated Domains entitlement (documented, [A1]).
- Devices do not fetch it from boppin.de. Apple's CDN fetches it and devices ask the CDN, at install and about once a week after (documented, [A1], [A4]). There is no way to invalidate the CDN's copy (documented, [A4]).
- The server must answer from any IP address and for any user agent; Apple publishes no IP ranges (documented, [A4], added 2025-05-15).
- Current Apple docs name no required content type. Apple's CDN accepted `binary/octet-stream` from tidal.com and a response with no `Content-Type` from www.deezer.com (measured). `application/json` is the safe choice.

### Android: `https://boppin.de/.well-known/assetlinks.json`

- Must answer HTTP 200 with `Content-Type: application/json`, over HTTPS, with no redirects (documented, [G3], [G9]).
- It lists the app's package name and the SHA-256 fingerprint of its signing certificate; with Play App Signing that is Google's key, shown in the Play Console (documented, [G3]).
- The app's manifest declares an intent filter for the host with `android:autoVerify="true"` (documented, [G4]).
- Google's checker fetches the file from Google's servers and rejects a wrong content type: for song.link it answered `ERROR_CODE_WRONG_CONTENT_TYPE ... expected 'Content-Type: application/json' but found text/html` (measured, [G10]).
- A changed file reaches Android 15+ devices within up to seven days; Android 14 and lower re-read it only when the app is installed or updated (documented, [G11]).

### Where the files would live in this repo

Two ways, both workable:

- **Static assets in `public/.well-known/`.** A matching asset is served before the Worker runs (documented, [C1]). Wrangler 4.157.0 (the pinned version) uploads everything in the directory except `.assetsignore`, `_headers` and `_redirects`, and takes the content type from the file extension; a file without one is served with no `Content-Type` (documented in Wrangler's source, read from `node_modules`). So `assetlinks.json` gets `application/json`, and the Apple file needs a `_headers` rule to get one (documented, [C2]). Needs a deploy check.
- **Two routes in `src/app.ts`** answering `Response.json(...)`. Full control over status and headers, and covered by the existing tests.

Today both addresses answer 404 with the HTML "Nothing here" page (measured). That is the right
answer while nothing is claimed: Apple's CDN records it as a plain 404.

### What breaks the check

| Cause | iOS | Android |
| --- | --- | --- |
| Redirect on the file | Not supported (documented, [A1], [A4]). Apple's CDN did follow on.soundcloud.com's 302 to soundcloud.com (measured), so the docs and the CDN disagree; do not rely on it | Not followed (documented, [G3], [G9]) |
| Content type | Not enforced by the CDN in two cases (measured) | Enforced (documented and measured) |
| Non-200 answer, HTML fallback page | Failure, e.g. `SWCERR00101 Bad HTTP Response: 404`, `SWCERR00401 Bad JSON content` (measured for bit.ly and song.link) | Any answer but 200 is an error (documented, [G9]) |
| `www` host | Each host needs its own entry and its own file (documented, [A1], [A4]) | Each host needs its own file (documented, [G4]) |
| A challenge, WAF rule or IP block in front of `/.well-known/` | Failure: the CDN is an automated client and must get the file from any IP and with any user agent (documented, [A4]) | Failure: any answer but 200 with JSON is an error (documented, [G9]) |

Notes for boppin.de:

- **`www`.** boppin only ever produces `boppin.de` links, so only that host needs claiming. The 308 from `www.boppin.de` applies to paths the Worker answers; static assets are served on `www` directly with 200 (measured with `/favicon.svg`). A route in `src/app.ts` would answer 308 on `www`, since the host check comes first.
- **The bot challenge.** `wrangler.jsonc` mentions a bot challenge on the zone; which product it is, is not in the repo. Cloudflare's Bot Fight Mode cannot be skipped for a path by any rule and "may challenge API or mobile app traffic" (documented, [C3]). Super Bot Fight Mode and custom rules can be skipped for a path (documented, [C4]). Whether the challenge hits Apple's CDN or Google's fetcher is not documented by anyone: it needs the check below. Five plain `curl` GETs to boppin.de today were not challenged (measured), which says little about Apple's and Google's clients.
- **`robots.txt`** disallows only `/api/`, so it does not stand in the way.

### Checking without a device or an app

- Apple's CDN: `curl -sD - -o /dev/null https://app-site-association.cdn-apple.com/a/v1/boppin.de`. A failure carries `Apple-Failure-Reason` and `Apple-Failure-Details` headers; a success carries `Apple-From` and the file (measured on six other domains).
- Google: `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://boppin.de&relation=delegate_permission/common.handle_all_urls` (documented, [G12]). A failure carries `errorCode` and a `debugString` (measured).
- Cloudflare lists every challenged request under Security > Analytics > Events, labelled by product (documented, [C3]).

Deploying the two files (even naming an app that is not in a store yet) and running these three
checks answers the bot-challenge question by measurement, before any app is built.

## 3. Leaving the app out of some links, and turning it off

### By address

- **iOS.** `components` match on path (`/`), query (`?`) and fragment (`#`), with `*`, `?` and `?*` wildcards; `"exclude": true` stops matching and keeps the link in the browser; the first match wins (documented, [A5]). A missing query item counts as an empty value, so `"?": {"show": "?*"}` matches only when `show` is present (documented, [A6]).
- **Android, every version.** The manifest's intent filter can limit the claim to a host and a path (`pathPrefix="/s/"`) (documented, [G4]).
- **Android 15+.** `assetlinks.json` can carry `dynamic_app_link_components`: path, query and fragment patterns with `exclude`, evaluated in order, changeable without an app update. They can narrow the manifest's scope, never widen it (documented, [G3]). Google fixed a Play services fault in September 2026 that made some devices ignore these rules (documented, [G2]).
- **Android 14 and lower** cannot exclude by query string. Either the app receives those links and hands them on, or the manifest uses the documented non-matching-path trick and claims nothing there (documented, [G4]).

A sketch for boppin's routes (`/s/<id>` is the share page; `/s/<id>/live` and `/s/<id>/links` are
the page's socket and JSON; `?show`, `?made` and `?app` are steps of the web flow):

```json
{
  "applinks": {
    "details": [
      {
        "appIDs": ["TEAMID.bundle.id"],
        "components": [
          { "/": "/s/*/*", "exclude": true },
          { "/": "/s/*", "?": { "show": "?*" }, "exclude": true },
          { "/": "/s/*", "?": { "made": "?*" }, "exclude": true },
          { "/": "/s/*", "?": { "app": "?*" }, "exclude": true },
          { "/": "/s/?*" }
        ]
      }
    ]
  }
}
```

This is a sketch, not a tested file: `swcutil verify` on a Mac checks patterns against addresses
(documented, [A4]). As written, `/s/<id>/` with a trailing slash would also stay in the browser.

The system decides from the address alone, before any request is made. It cannot know whether a
browser has a Saved app, or who is a Maker. Any per-link opt-out has to be in the link itself, as
the music apps do it (section 6).

### By the person

- **iOS.** Long-pressing a link offers "Open in <app>" and "Open in <browser>"; the choice becomes the default for that domain until the person long-presses again and picks the other (documented, [A4]). A vendor also describes a status-bar button that switches it off after an app open (reported, [R1]; device check on current iOS). Apple's docs describe no API for the app to read or change that choice.
- **Android.** Settings > Apps > the app > Open by default > "Open supported links", per domain (documented, [G11]). The app can read the state with `DomainVerificationManager` and open that settings screen with `ACTION_APP_OPEN_BY_DEFAULT_SETTINGS` (documented, [G11]).

### By the app, after the fact

- **iOS.** When an app opens a universal link to its own site with `UIApplication.open`, the link goes to the browser, not back into the app (documented, [A2]). So the app can hand any link back to the web share page; the person sees the app first, then the browser.
- **Android.** The app can start the browser for the same address. It has to name the browser's package, or the intent resolves back to the app itself (inferred from [G5]; device check).

## 4. What claiming does to Auto-open

Today (`src/saved-app.ts`): the tap opens a browser, the browser sends the `app` cookie, and the
Worker answers 302 to the bop's real link for that App, unless the visitor is a Preview bot, the
Maker (`?made`) or asked for the page (`?show`). The music app then takes its own link. On iOS a
link that redirects to a universal link is routed through the browser to the app (documented, [A4]:
"allowed, although not preferred").

With the app claiming `/s/<id>`, on a device that has it:

- The tap starts boppin's app with the address. No request reaches boppin.de, so no cookie is read and no 302 is sent (documented mechanism, [A2], [A3], [G1]).
- **The browser's Saved app does not carry over.** An app cannot read a browser's website data (documented for iOS, [A7]). The app needs its own Saved app, and a person who saved one in the browser picks again in the app.
- **Two Saved apps then exist on one device.** The app's applies to taps that reach the app; the browser's cookie still applies to typed or pasted addresses, to the chat apps that keep the tap in their own browser, and to anyone who switched the claim off.
- **The app has to fetch the bop.** Today's `/s/<id>/links` answers the real links as JSON but only finds the bop: unlike the share page it starts no look and no re-check. The API the apps call would have to cover that.
- **The path is no longer one redirect.** It becomes: app starts, app fetches, app opens the music app. Whether that feels faster or slower than browser plus redirect is a device check.
- **Nothing changes for the web flow in Safari.** Same-domain taps and typed addresses stay in the browser (documented, [A2], [A4]), so the paste box and the Maker's arrival are not taken over. On Android, whether Chrome hands a same-site navigation to the app is a device check; excluding `?made` covers Android 15+.
- **Safari shows a banner** offering the app on boppin.de pages once the claim exists (documented, [A4]).

## 5. How an app forwards into the music app

- **iOS.** A universal link always launches the app and brings it to the front; there is no silent hand-off (documented, [A3]). The app then calls `UIApplication.open(realLink, options: [.universalLinksOnly: true])`, which opens the music app only if it is installed and claims that link, and reports failure otherwise (documented, [A8]). On failure the app shows its own bop view or opens the browser. What the switch looks like (the flash of boppin's app, the back-to-boppin marker in the music app) is a device check.
- **Android.** The receiving activity can start the music app with `ACTION_VIEW` plus `FLAG_ACTIVITY_REQUIRE_NON_BROWSER`, catch `ActivityNotFoundException` when no app takes it, and finish itself (documented, [G7]). It still has to fetch the bop first, so some waiting state is visible. Device check.
- **The real links are themselves claimed.** Of the catalog's hosts, `open.spotify.com`, `www.deezer.com`, `music.youtube.com`, `tidal.com` and `soundcloud.com` serve both association files, and `music.apple.com` serves the Android one (measured). Amazon Music, Qobuz, Audiomack, QQ Music and Bandcamp were not checked.

## 6. What comparable link apps do

Measured from each host's `/.well-known/` files and Apple's CDN.

| Service | What it claims | What a tap does |
| --- | --- | --- |
| Songlink / Odesli (`song.link`, `odesli.co`, `album.link`) | Nothing: both addresses answer the site's HTML page, and Apple's CDN records a failure | Always the browser |
| Bitly (`bit.ly`) | Nothing: 404 for both files. `bitly.com` lists Bitly's iOS app for saved passwords only | Always the browser, although Bitly has an app |
| Linktree (`linktr.ee`) | iOS: only `/admin...`, `/notifications...`, sign-in and email-tracking paths. Profile pages are not listed. The Android manifest was not read | A visitor's tap on a profile link stays in the browser; only the owner's own admin links open the app |
| Spotify short links (`spotify.link`) | Everything except `/e/*` and links with `$web_only=true` | Opens Spotify; the marker forces the web |
| Spotify (`open.spotify.com`) | Tracks, albums and the like; `/__noul__/*` is excluded | Opens Spotify; a `/__noul__/` path forces the web |
| TIDAL (`tidal.com`) | Its content paths; `?noapp=true` is excluded on iOS and, through dynamic rules, on Android 15+ | Opens TIDAL; the marker forces the web |
| Deezer (`link.deezer.com`) | Everything | Opens Deezer |
| Music smart links on `lnk.to` and `ffm.to` | No files found (404 or 403 to a plain GET) | Always the browser |

The pattern: services whose links exist to send people somewhere else (Songlink, Bitly, Linktree
for visitors, the music smart-link services) do not claim them. Services whose links point at
their own content claim them and keep an address-level way out.

## 7. Options

Each line under an option is what a Receiver experiences.

**A. Claim nothing.** The app is the share-sheet entry and its own screens; links stay web links.

- Without the app: today's behaviour.
- With the app: today's behaviour too. Saved app keeps one meaning, the browser's.
- Nothing to verify, nothing for the bot challenge to break. What Songlink, Bitly and Linktree's visitor links do.
- Can be added later with an app update and the two files.

**B. Claim `/s/<id>` and show the bop in the app.** No Auto-open in the app.

- Without the app: today's behaviour.
- With the app, from a chat app that hands taps to the system: the app opens on its bop view; one more tap reaches the music app. A browser Saved app is skipped, so someone used to Auto-open now taps once more.
- With the app, from Instagram or Messenger: the web share page, with the browser's Saved app.

**C. Claim `/s/<id>` and forward from the app.** The app keeps its own Saved app.

- Without the app: today's behaviour.
- With the app and a Saved app set in it: the app comes to the front, then the music app. Two app switches in place of browser plus redirect.
- With the app and none set: the bop view, as in B.
- From Instagram or Messenger: the web share page, with the browser's Saved app, which may differ from the app's.

**D. Claim on one platform only, or with an opt-out marker.** The platforms are independent: either can claim alone. An excluded query item (boppin's `?show=1` already means "show the page") gives links that always stay on the web, the way TIDAL and Spotify do it. On Android 14 and lower the app would have to hand such links back itself.

Reversing a claim is slow. Removing it reaches iOS devices within about a week and Android 15+
within up to seven days; Android 14 and lower keep the old answer until the app is updated or
reinstalled (documented, [A1], [G11]). Adding a claim later is the cheap direction.

## 8. Device checks this leaves open

1. Tap a claimed link in each chat app of the table on a current iPhone and a current Android phone, with the app installed. Telegram first: source and vendor report disagree.
2. WhatsApp on iPhone again once its in-app browser ships.
3. Options B and C side by side with today's Auto-open, timed from tap to music.
4. iOS: what the forward looks like (app flash, back marker), and whether the status-bar switch-off still exists.
5. Android: whether Chrome hands the paste box's navigation to `/s/<id>?made=1` to the app.
6. After a deploy: the two public checkers and Cloudflare's event log, to see whether the bot challenge stops Apple's CDN or Google's fetcher.
7. That Wrangler uploads `public/.well-known/` and what `Content-Type` the Apple file gets.

## 9. Where the ticket's premise needs adjusting

- "A Receiver" with the app is in practice a Maker: nobody else has a reason to install it.
- The Saved app is already per browser, and chat apps' own browsers each count as one. Claiming adds one more place a Saved app can live; it does not break a single shared setting.
- Redirects and content type are weaker breakers on iOS than the docs say (measured), and hard ones on Android.
- `www.boppin.de` does not answer 308 for static assets (measured), only for what the Worker answers.
- A bot challenge may or may not break the check: nobody documents it, and Bot Fight Mode has no per-path exception. It can be settled by measurement before an app exists.

## 10. New questions for later tickets

- Which bot product is on the zone, and does it challenge the apps' own calls to boppin.de? Cloudflare says Bot Fight Mode "may challenge API or mobile app traffic". This matters for the API whatever #13 decides.
- If the app shows or forwards bops: the API needs a read of a bop by ID that starts a look or re-check the way opening the share page does.
- If the app has a Saved app: is it the same idea as the browser's, set and stopped the same way, and what does the glossary call it?
- Does the minimum Android version sit below 15? Then query-string exclusions do not exist there.

## Sources

All read 2026-11-30.

Apple

- [A1] [Supporting associated domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains)
- [A2] [Allowing apps and websites to link to your content](https://developer.apple.com/documentation/xcode/allowing-apps-and-websites-to-link-to-your-content)
- [A3] [Supporting universal links in your app](https://developer.apple.com/documentation/xcode/supporting-universal-links-in-your-app)
- [A4] [TN3155: Debugging universal links](https://developer.apple.com/documentation/technotes/tn3155-debugging-universal-links) (revised 2025-05-15)
- [A5] [applinks.Details.Components](https://developer.apple.com/documentation/bundleresources/applinks/details-swift.dictionary/components-swift.dictionary)
- [A6] [What's New in Universal Links, WWDC 2019](https://developer.apple.com/videos/play/wwdc2019/717/) (transcript)
- [A7] [SFSafariViewController](https://developer.apple.com/documentation/safariservices/sfsafariviewcontroller)
- [A8] [universalLinksOnly](https://developer.apple.com/documentation/uikit/uiapplication/openexternalurloptionskey/universallinksonly)

Android and Google

- [G1] [Android deep links and App Links overview](https://developer.android.com/training/app-links)
- [G2] [About App Links](https://developer.android.com/training/app-links/about) (updated 2026-10-28)
- [G3] [Configure website associations and dynamic rules](https://developer.android.com/training/app-links/configure-assetlinks) (updated 2026-10-28)
- [G4] [Add App Links](https://developer.android.com/training/app-links/add-applinks) (updated 2026-10-28)
- [G5] [Android 12 behavior changes: web intent resolution](https://developer.android.com/about/versions/12/behavior-changes-all#web-intent-resolution)
- [G6] [Using Custom Tabs with Android 11](https://developer.chrome.com/blog/custom-tabs-android-11)
- [G7] [Package visibility use cases: let non-browser apps handle URLs](https://developer.android.com/training/package-visibility/use-cases)
- [G8] [Overview of Android Custom Tabs](https://developer.chrome.com/docs/android/custom-tabs)
- [G9] [Digital Asset Links: create a statement list](https://developers.google.com/digital-asset-links/v1/create-statement) (updated 2025-08-28)
- [G10] `https://digitalassetlinks.googleapis.com/v1/statements:list` answers for spotify.link and song.link
- [G11] [Verify App Links](https://developer.android.com/training/app-links/verify-android-applinks) and [Troubleshoot App Links](https://developer.android.com/training/app-links/troubleshoot)
- [G12] [Test App Links](https://developer.android.com/training/app-links/test-applinks)

Cloudflare

- [C1] [Workers static assets: routing with a Worker script](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)
- [C2] [Workers static assets: headers](https://developers.cloudflare.com/workers/static-assets/headers/)
- [C3] [Bot Fight Mode](https://developers.cloudflare.com/bots/get-started/bot-fight-mode/) (modified 2026-08-03)
- [C4] [Super Bot Fight Mode](https://developers.cloudflare.com/bots/get-started/super-bot-fight-mode/)

Published source code

- [S1] Telegram for iOS: [`OpenUrl.swift`](https://github.com/TelegramMessenger/Telegram-iOS/blob/master/submodules/TelegramUI/Sources/OpenUrl.swift) and `AppDelegate.swift` (master, last commit 2026-11-02)
- [S2] Telegram for Android: [`Browser.java`](https://github.com/DrKLO/Telegram/blob/master/TMessagesProj/src/main/java/org/telegram/messenger/browser/Browser.java) (master, last commit 2026-11-29)
- [S3] Signal for iOS: [`ConversationViewController+CVComponentDelegate.swift`](https://github.com/signalapp/Signal-iOS/blob/main/Signal/ConversationView/ConversationViewController%2BCVComponentDelegate.swift)
- [S4] Signal for Android: [`LinkActions.kt`](https://github.com/signalapp/Signal-Android/blob/main/core/util/src/main/java/org/signal/core/util/LinkActions.kt)

Published source can differ from the build in the stores.

Reports

- [R1] Branch, [Universal Links](https://help.branch.io/using-branch/docs/universal-links) (updated 2026-08-20)
- [R2] Airbridge, [What breaks when a deep link is opened from inside a social app browser](https://www.airbridge.io/en/blog/deep-link-opened-in-social-app-browser-what-breaks) (updated 2026-11-19)
- [R3] Linkrunner, [Universal Links and App Links break in in-app browsers](https://linkrunner.io/blog/universal-links-app-links-break-in-app-browsers) (2026-11-05)
- [R4] MacRumors, [WhatsApp developing in-app browser for all chat links on iPhone](https://www.macrumors.com/2026/10/21/whatsapp-developing-browser-for-chat-links) (2026-10-20)
- [R5] WABetaInfo, [WhatsApp is testing an in-app browser for chats on iOS](https://wabetainfo.com/whatsapp-is-testing-an-in-app-browser-for-chats-on-ios/) (not readable directly; as summarised by [R4] and search results)
- [R6] Meta developer community, [Deeplinks are not working on Android Instagram Browser](https://developers.facebook.com/community/threads/470205278761649) (no staff answer)
- [R7] Discord community posts, [Opened links don't follow devices settings (Android)](https://support.discord.com/hc/en-us/community/posts/20936222425239-Opened-links-don-t-follow-devices-settings-Android) and [Give us agency over in-app browsing](https://support.discord.com/hc/en-us/community/posts/360047973232-Give-us-agency-over-in-app-browsing) (not readable directly; from search summaries)

The three vendors in R1 to R3 sell deep-link services and do not agree with each other on every
app; they are leads for the device checks, not answers.

Measured on 2026-11-30

- `boppin.de`: `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` answer 404 HTML; `www.boppin.de/favicon.svg` answers 200; `www.boppin.de/.well-known/assetlinks.json` answers 308.
- `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` of song.link, odesli.co, album.link, linktr.ee, open.spotify.com, spotify.link, bit.ly, bitly.com, music.apple.com, tidal.com, link.deezer.com, www.deezer.com, music.youtube.com, soundcloud.com, on.soundcloud.com, lnk.to and ffm.to.
- Apple's CDN (`https://app-site-association.cdn-apple.com/a/v1/<host>`) for spotify.link, linktr.ee, on.soundcloud.com, song.link, bit.ly, tidal.com and www.deezer.com.
- Wrangler 4.157.0's asset upload code, read from the installed package.
