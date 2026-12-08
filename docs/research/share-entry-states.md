# What the iOS Share entry shows today, state by state

Research for #234 "What does the share entry show today, state by state?", under the map #231 "Map: boppin's
entries in the iOS share sheet". Read from `main` at `4916b2a` and the `screenshots` branch on 2026-12-08. Nothing
was run: every claim below is read from the code, the saved answers, the tests and the pictures, with `file:line`.
Where something is inferred rather than read, it says so.

The specifying issues: spec #53 "Spec: the boppin apps for iPhone and Android, v1" (User Stories 1–14 and
"Implementation Decisions: Share entry"), #114 "iOS Share entry: share a song and get the Second share sheet" (built
in PR #175) and #115 "iOS Share entry: waiting, refusals and Try again" (built in PR #179).

## How it is built

- The Share entry is a share extension named "boppin" with the boppin app's icon
  (`ios/Share/Info.plist:17-19`). iOS offers it for shared text, or for one web link
  (`ios/Share/Info.plist:36-45`).
- `ShareViewController` hosts the SwiftUI `ShareScreen`, reads what was shared, makes the bop and opens the Second
  share sheet (`ios/Share/ShareViewController.swift:12-60`).
- `ShareEntry` holds the state, one of four: `bopping`, `takingAWhile`, `refused(Refusal)`, `handingOver(URL)`
  (`ios/BoppinKit/Sources/BoppinKit/ShareEntry.swift:11-17`). It starts in `bopping`
  (`ShareEntry.swift:31`).
- `ShareScreen` draws one of only two faces (`ios/BoppinKit/Sources/BoppinKit/ShareScreen.swift:24-29`):
  - **Waiting** for `bopping`, `takingAWhile` and `handingOver`: the record turning, "bopping", and "Your music
    app is taking a while." only in `takingAWhile` (`ShareScreen.swift:26`, `ShareScreen.swift:48-68`).
  - **Refused** for `refused`: the refusal's text, and Try again when it can retry
    (`ShareScreen.swift:28`, `ShareScreen.swift:72-100`).
- **Close** is under either face, always (`ShareScreen.swift:30-38`). It ends the extension
  (`ShareViewController.swift:62-64`), which leaves the person in their music app.
- The record is `TurningRecord(playing: true)`, 120 pt, turning fast
  (`ShareScreen.swift:52-53`). It stands still in a Screens run and under Reduce Motion
  (`ios/BoppinKit/Sources/BoppinKit/TurningRecord.swift:22-23`). A tap on it changes nothing here: it is already
  turning fast (`TurningRecord.swift:26`, `TurningRecord.swift:31`).
- The screen scrolls only when the largest text sizes push it past the sheet (`ShareScreen.swift:21-22`).

### The texts the screen can show

Every text comes from `ios/BoppinKit/Sources/BoppinKit/Localizable.xcstrings`, which `libs/texts` writes from
`libs/texts/en.json` and `libs/texts/de.json`. The two files keep each key on the same line, so one line number
cites both. The system picks the language (`ios/BoppinKit/Sources/BoppinKit/Texts.swift:3-5`). The Share entry's
`Info.plist` lists `en` and `de` (`ios/Share/Info.plist:11-16`).

| Key | English | German | Source |
|---|---|---|---|
| `pasteBoxBopping` | bopping | bopping | `libs/texts/en.json:49` |
| `takingAWhile` | Your music app is taking a while. | Deine Musik-App braucht gerade etwas länger. | `en.json:39` |
| `tryAgain` | Try again | Noch mal versuchen | `en.json:37` |
| `close` | Close | Schließen | `en.json:38` |

A refusal says its own text alone. The Paste box's "Paste a … song link instead" is left out, because a share sheet
has nothing to paste into (`ShareEntry.swift:49-53`, `Texts.swift:81-91`). A code this boppin app has no text for,
or a known code missing one of its values, says the generic `noSuchEndpoint` text (`Texts.swift:82-87`,
`Texts.swift:120-122`).

## The states

### 0. Tap: the music app's share sheet

- **Trigger**: Share in a music app, then the "boppin" tile in the row of apps.
- **Shows**: the system's sheet, not boppin's.
- **Screenshots** (looked at, never compared):
  - Safari sharing the stand-in's page:
    [light](https://github.com/IIxauII/boppin/blob/screenshots/screenshots/5b673c40614ce534cf345e0ff08b3b23d8cf4bc4/ios-share-first-sheet-light.webp?raw=true),
    [dark](https://github.com/IIxauII/boppin/blob/screenshots/screenshots/5b673c40614ce534cf345e0ff08b3b23d8cf4bc4/ios-share-first-sheet-dark.webp?raw=true).
  - The live test sharing Deezer's page:
    [light](https://github.com/IIxauII/boppin/blob/screenshots/screenshots/059101821ba53386686ec3a90032417fb0a24dfc/ios-live-first-sheet-light.webp?raw=true).

### 1. Reading what was shared

- **Trigger**: the extension loads (`ShareViewController.swift:12-28`).
- **What happens**: `SharedText.read` loads every item the share sheet handed over (`ShareEntry.swift:192-225`).
  `pick` then chooses what to send (`ShareEntry.swift:183-187`), first match wins:
  1. A text that holds a link or an ISRC, as it came.
  2. Else the first link.
  3. Else the first text that isn't blank.
  4. Else "" (nothing shared).
- **Shows**: the Waiting face with "bopping" and Close, because the state starts as `bopping`
  (`ShareEntry.swift:31`). On screen it is the same as state 2.
- **Timing**: no clock runs yet. The 2 s and 15 s count from when the request starts
  (`ShareViewController.swift:26-27`, `ShareEntry.swift:86-92`). How long iOS's item loading takes is not measured
  anywhere.
- **Buttons**: Close.
- **Screenshot**: none on its own (it looks like state 2).

### 2. Bopping (0–2 s)

- **Trigger**: `ShareEntry.bop` sends the text, as it came, to `POST /api/v1/bops`
  (`ShareEntry.swift:56-68`, `ios/BoppinKit/Sources/BoppinKit/Bops.swift:120-139`).
- **Shows**: the turning record, "bopping" (muted, semibold) and Close (`ShareScreen.swift:52-58`).
- **Buttons**: Close ends the Share entry. The Worker finishes the paste anyway, because the bop is made under
  `ctx.waitUntil` (`worker/src/app-endpoints.ts:167-168`).
- **Ends**:
  - The bop is made: state 4.
  - A refusal comes back: state 5 or 6.
  - 2 s pass with no answer: state 3 (`ShareEntry.swift:28`, `ShareEntry.swift:91`, `ShareEntry.swift:95-96`).
- **Screenshot**: none of "bopping" alone, without the second line. The only pictures of it are the ones under the
  Second share sheet in state 4.

### 3. Taking a while (2–15 s)

- **Trigger**: 2 s after the request started, with no answer yet (`ShareEntry.swift:13-14`,
  `ShareEntry.swift:28`).
- **Shows**:
  - The turning record and "bopping".
  - Under it, muted: "Your music app is taking a while." / "Deine Musik-App braucht gerade etwas länger."
    (`ShareScreen.swift:59-66`).
  - VoiceOver announces the line once (`ShareScreen.swift:65`).
- **Buttons**: Close.
- **Ends**:
  - The bop is made before 15 s: state 4. The "taking a while" line disappears, because `handingOver` draws
    Waiting without it (`ShareScreen.swift:26`).
  - A refusal comes back: state 5 or 6.
  - 15 s pass: the Share entry gives up with `musicAppNotAnswering`, which is state 5
    (`ShareEntry.swift:29`, `ShareEntry.swift:100-104`). The request is cancelled, and an answer after giving up
    is never shown (`ShareEntry.swift:84-88`, `ShareEntry.swift:101-102`).
- **Timeouts**: the request sets no timeout of its own (`Bops.swift:159-164`), so iOS's default for a URL request
  applies (60 s, Apple's default, not set in this repo). Inferred: the 15 s give-up always comes first.
- **Screenshot**: `share-entry-waiting`, current reference set `4b05dbe`:
  [light](https://github.com/IIxauII/boppin/blob/screenshots/references/ios/4b05dbed2bc600d1bd0647e124cfbc71bbeab309/ios-share-entry-waiting-light.png?raw=true),
  [dark](https://github.com/IIxauII/boppin/blob/screenshots/references/ios/4b05dbed2bc600d1bd0647e124cfbc71bbeab309/ios-share-entry-waiting-dark.png?raw=true).
  Taken by `testTheShareEntryTakingAWhileThenGivingUp`, against a stand-in answer held 20 s
  (`ios/UITests/ScreensTests.swift:101-108`, `libs/bop/answers/by-hand/v1/bops/answers-after-20-s.json`).

### 4. Handing over: the Second share sheet

- **Trigger**: the Worker answers with a bop. The state becomes `handingOver(shortLink)`
  (`ShareEntry.swift:63-64`). `PassOn` takes the bop's `shortLink`, which never carries `?made=1`
  (`ios/BoppinKit/Sources/BoppinKit/PassOn.swift:8-10`, `Bops.swift:6-7`).
- **What happens**: `ShareViewController` presents a `UIActivityViewController` holding the link alone
  (`ShareViewController.swift:50-60`).
  - It waits until the view has appeared, because a sheet presented earlier never shows
    (`ShareViewController.swift:31-36`).
  - On an iPad the sheet is a popover from the middle of the view (`ShareViewController.swift:53-55`).
- **Shows**:
  - The system share sheet with "boppin.de" as its header, the short link's host
    (`ios/UITests/ShareFromSafari.swift:90-94`).
  - Behind it, the Waiting face still says "bopping" with the record turning, because `handingOver` draws Waiting
    (`ShareScreen.swift:25-26`). The sheet covers Close.
  - **boppin itself is listed in the Second share sheet's row of apps** (visible in both screenshots below).
    Nothing excludes it: no `excludedActivityTypes` is set (`ShareViewController.swift:52`). Spec #53 asks for
    boppin to be left out only on Android (User Story 13).
- **Buttons**: the system's own buttons: an app to send to, Copy, and the rest. boppin never writes the clipboard;
  Copy is the sheet's own (`ios/CLAUDE.md`, "Share/").
- **Ends**: whatever ends the sheet (sent, copied or closed) ends the Share entry and leaves the person in the music
  app (`ShareViewController.swift:5-7`, `ShareViewController.swift:56-58`). Spec #53 User Story 11 accepts that
  closing it lands back in the music app.
- **Screenshots** (looked at, never compared; only the nightly `safari` job and the live test reach it):
  - Live test, boppin.de, 2026-12-05: [light](https://github.com/IIxauII/boppin/blob/screenshots/screenshots/059101821ba53386686ec3a90032417fb0a24dfc/ios-live-second-sheet-light.webp?raw=true).
    It shows the record and "bopping" over the sheet. This is today's look, since no Share entry file has changed
    after #179.
  - Screens, stand-in, 2026-12-03 (`5b673c4`, during PR #175, before #179's waiting screen):
    [light](https://github.com/IIxauII/boppin/blob/screenshots/screenshots/5b673c40614ce534cf345e0ff08b3b23d8cf4bc4/ios-share-second-sheet-light.webp?raw=true),
    [dark](https://github.com/IIxauII/boppin/blob/screenshots/screenshots/5b673c40614ce534cf345e0ff08b3b23d8cf4bc4/ios-share-second-sheet-dark.webp?raw=true).
    It shows "bopping" and Close but no record above the sheet. It is older than today's code.
  - No dark picture of today's Second share sheet.

### 5. Refused, with Try again

- **Trigger**: a refusal whose `canRetry` is true (`ShareEntry.swift:44-47`). There are five ways in, listed in the
  table below.
- **Shows**:
  - The refusal's text: 17 pt, centred, in the primary colour, not muted (`ShareScreen.swift:84-87`). VoiceOver
    announces it (`ShareScreen.swift:88`).
  - Try again: a filled button (`ShareScreen.swift:89-97`).
  - Close: an outlined button (`ShareScreen.swift:30-38`).
  - No record.
- **Buttons**:
  - **Try again** sends the same text once more (`ShareEntry.swift:70-73`). The state goes back to `bopping`, with
    a fresh 2 s and 15 s (`ShareEntry.swift:61`, `ShareEntry.swift:82-92`). When the bop is made, the Second share
    sheet opens (`ShareViewController.swift:43-48`). There is no limit on how often it can be tapped. After a 15 s
    give-up the Worker keeps making the bop, so a later Try again usually finds it at once
    (`worker/src/app-endpoints.ts:167`, `worker/src/looks.ts:161-164`).
  - **Close** ends the Share entry.
- **Screenshot**: `share-entry-not-answering`, the 15 s give-up:
  [light](https://github.com/IIxauII/boppin/blob/screenshots/references/ios/4b05dbed2bc600d1bd0647e124cfbc71bbeab309/ios-share-entry-not-answering-light.png?raw=true),
  [dark](https://github.com/IIxauII/boppin/blob/screenshots/references/ios/4b05dbed2bc600d1bd0647e124cfbc71bbeab309/ios-share-entry-not-answering-dark.png?raw=true)
  (`ScreensTests.swift:110-115`). The other texts in this state have no picture.

| Way in | Trigger | English | German | Texts |
|---|---|---|---|---|
| Give-up at 15 s | No answer within 15 s (`ShareEntry.swift:100-104`) | A music service isn't answering right now. Try again in a minute. | Ein Musikdienst antwortet gerade nicht. Versuch es in einer Minute noch mal. | `en.json:32` |
| `musicAppNotAnswering` from the Worker | A music app didn't answer during the paste (`worker/src/lib/errors.ts:54-56`, `worker/src/looks.ts:225`) | same as the give-up | same | `en.json:32` |
| Not boppin's answer | A body that is neither a bop nor a refusal, such as a bot challenge page (`Bops.swift:96-97`, `Bops.swift:148-156`) | same as the give-up | same | `en.json:32` |
| `lookFailed` | A failed step that isn't a refusal (`worker/src/looks.ts:284-289`), or an unhandled error under `/api/` (`worker/src/router.ts:153-156`) | A music service didn't answer. Try again in a minute. | Ein Musikdienst hat nicht geantwortet. Versuch es in einer Minute noch mal. | `en.json:33` |
| `noConnection` | The request threw: offline, or the connection failed (`Bops.swift:94-95`, `Bops.swift:143-147`) | No connection. Check that you're online, then try again. | Keine Verbindung. Prüf, ob du online bist, und versuch es noch mal. | `en.json:36` |
| An unknown code with `canRetry: true` | A newer Worker's code (`libs/paste/answers/by-hand/v1/unknown-code.json`) | boppin can't answer that. Updating boppin may help. | Darauf kann boppin nicht antworten. Ein Update von boppin hilft vielleicht. | `en.json:34` (generic) |

### 6. Refused, Close only

- **Trigger**: a refusal whose `canRetry` is false.
- **Shows**: the refusal's text and Close, nothing else (`ShareScreen.swift:84-89`, `ShareScreen.swift:30-38`).
- **Buttons**: Close.
- **Screenshot**: `share-entry-refusal`, Tidal (`notASourceMusicApp`):
  [light](https://github.com/IIxauII/boppin/blob/screenshots/references/ios/4b05dbed2bc600d1bd0647e124cfbc71bbeab309/ios-share-entry-refusal-light.png?raw=true),
  [dark](https://github.com/IIxauII/boppin/blob/screenshots/references/ios/4b05dbed2bc600d1bd0647e124cfbc71bbeab309/ios-share-entry-refusal-dark.png?raw=true)
  (`ScreensTests.swift:122-136`). No other code has a picture.

The codes a share can end in (`libs/paste/src/refusals.ts:17-44`). Their saved answers are in
`libs/paste/answers/saved/v1/bops/`.

| Code | Trigger | English | German | Texts |
|---|---|---|---|---|
| `emptyPasteBox` | Nothing shared, or only blank text: `pick` gives "" (`ShareEntry.swift:186`, `libs/paste/src/parse-url.ts:65`) | Nothing to convert yet. | Noch nichts zum Umwandeln. | `en.json:18` |
| `pasteTooLong` | Text over 2048 characters (`parse-url.ts:66`), or a body over 8 KiB (`worker/src/app-endpoints.ts:147`, `app-endpoints.ts:155`) | That's too long to be a song link. | Das ist zu lang für einen Songlink. | `en.json:19` |
| `notALink` | Text with no link the Worker can read: words (`worker/src/looks.ts:169`), a link that won't parse (`parse-url.ts:80-81`), or a bad `spotify:` URI (`parse-url.ts:87`) | That doesn't look like a link. | Das sieht nicht nach einem Link aus. | `en.json:20` |
| `unknownSite` | A link to a host boppin doesn't know (`parse-url.ts:84`, `parse-url.ts:161-162`) | boppin doesn't know that site. | boppin kennt diese Website nicht. | `en.json:22` |
| `notASourceMusicApp` | Amazon Music, SoundCloud or Qobuz (`parse-url.ts:34-39`, `parse-url.ts:143-145`), or a switched-off source music app (`looks.ts:170-172`) | {musicApp} links can't be converted yet. | Links von {musicApp} lassen sich noch nicht umwandeln. | `en.json:23` |
| `boppinLinkNotABop` | A boppin.de link that isn't `/s/<id>` (`parse-url.ts:136-141`) | That boppin link doesn't point to a song. | Dieser boppin-Link führt zu keinem Song. | `en.json:24` |
| `noSuchBop` | A boppin.de `/s/<id>` with no bop (`looks.ts:175-177`) | That boppin link doesn't exist any more. | Diesen boppin-Link gibt es nicht mehr. | `en.json:25` |
| `notASong` | An album, playlist or artist page (`parse-url.ts:156-157`) | boppin converts single songs for now, not albums, playlists or artists. | boppin wandelt bisher nur einzelne Songs um, keine Alben, Playlists oder Künstler. | `en.json:26` |
| `notASongLink` | A music app's link to no song (`parse-url.ts:158-159`) | That {musicApp} link doesn't point to a song. | Dieser Link von {musicApp} führt zu keinem Song. | `en.json:27` |
| `musicAppShortLinkNotASong` | A music app's short link that leads to no song (`worker/src/lib/short-links.ts:33-34`) | That short link doesn't lead to a song. | Dieser Kurzlink führt zu keinem Song. | `en.json:28` |
| `musicAppHasNoSong` | The music app has no song at that link (`worker/src/lib/errors.ts:58-60`) | {musicApp} doesn't have a song at that link. | {musicApp} hat unter diesem Link keinen Song. | `en.json:29` |
| `isrcNotFound` | A shared ISRC Deezer doesn't know (`worker/src/music-apps/deezer.ts:21`) | boppin couldn't find a song with the ISRC {isrc}. | boppin hat keinen Song mit der ISRC {isrc} gefunden. | `en.json:30` |
| `songNotFound` | No ISRC found for the song (`looks.ts:224-226`) | boppin couldn't find this song. | boppin hat diesen Song nicht gefunden. | `en.json:31` |
| `noSuchEndpoint` | `/api/v1/bops` gone or answered with the wrong method (`app-endpoints.ts:236-239`), or an unknown code with `canRetry: false` (`Texts.swift:82`) | boppin can't answer that. Updating boppin may help. | Darauf kann boppin nicht antworten. Ein Update von boppin hilft vielleicht. | `en.json:34` |
| `appTooOld` | `/api/v1/bops` ended (`app-endpoints.ts:234-235`). No version is ended today (`app-endpoints.ts:223`) | This version of boppin no longer works. Update boppin to keep using it. | Diese Version von boppin funktioniert nicht mehr. Aktualisiere boppin, um es weiter zu nutzen. | `en.json:35` |

These codes can't reach the Share entry:

- `songSearchShort`, `songSearchLimit` and `songSearchDown` are answered only at `/api/v1/suggestions`
  (`app-endpoints.ts:105-112`).
- `songSearchNeedsScript` is answered only by boppin.de's form post (`worker/src/router.ts:79`). It has no iOS text:
  the key is missing from `Localizable.xcstrings`, and `en.json:21` builds it for the Worker alone.

A unit test checks that exactly `lookFailed`, `musicAppNotAnswering` and an unknown code with `canRetry` offer Try
again among the saved and hand-written answers. Every saved refusal is also checked in English and German for no
paste hint (`ios/BoppinKit/Tests/BoppinKitTests/ShareEntryTests.swift:208-266`).

### End

- **Close**, in states 1–3, 5 and 6: `completeRequest`, back to the music app (`ShareViewController.swift:62-64`).
- **The Second share sheet ending**, in state 4 (`ShareViewController.swift:56-58`).
- The Share entry keeps the shared text in memory only, for Try again. It never logs it (`ShareEntry.swift:35-36`,
  `ShareEntry.swift:55`).

## Why the card shows different texts

Read from the code above. That these are what the owner noticed is inferred.

- **"bopping" alone or with a second line**: within 2 s the card says "bopping"; after 2 s it adds "Your music app
  is taking a while." (`ShareScreen.swift:59-66`).
- **The line disappears at the hand-over**: when the bop arrives between 2 and 15 s, the line goes away as the Second
  share sheet rises, because `handingOver` draws Waiting without it (`ShareScreen.swift:26`).
- **"bopping" under a finished share**: the card under the Second share sheet keeps saying "bopping" after the bop
  is made (`ShareScreen.swift:25-26`; live screenshot above).
- **"music app" and "music service" for one wait**: the wait says "Your music app is taking a while", while the
  give-up seconds later says "A music service isn't answering right now". The give-up, a Worker-side
  `musicAppNotAnswering` and a non-JSON answer all show this same text. `lookFailed` reads almost the same but in
  the past tense: "didn't answer".
- **Each refusal has its own text**: 15 codes can end a share with Close alone, and five ways in end with Try again.
  The longest (`notASong`, `appTooOld`) wrap to two or three lines. Only Tidal's has a picture.

## State diagram

```mermaid
stateDiagram-v2
    direction TB
    [*] --> FirstSheet: Share in a music app
    FirstSheet --> Reading: tap boppin
    Reading --> Bopping: text picked, POST /api/v1/bops
    Bopping --> TakingAWhile: 2 s, no answer
    Bopping --> HandingOver: bop made
    TakingAWhile --> HandingOver: bop made before 15 s
    Bopping --> RefusedTryAgain: canRetry refusal or no connection
    TakingAWhile --> RefusedTryAgain: 15 s give-up, or canRetry refusal
    Bopping --> RefusedClose: refusal, canRetry false
    TakingAWhile --> RefusedClose: refusal, canRetry false
    RefusedTryAgain --> Bopping: Try again, fresh 2 s and 15 s
    HandingOver --> [*]: sent, copied or closed
    Reading --> [*]: Close
    Bopping --> [*]: Close
    TakingAWhile --> [*]: Close
    RefusedTryAgain --> [*]: Close
    RefusedClose --> [*]: Close

    FirstSheet: Music app's share sheet
    Reading: Reading the share (looks like Bopping)
    Bopping: Record, "bopping", Close
    TakingAWhile: Record, "bopping", "Your music app is taking a while.", Close
    HandingOver: Second share sheet over record and "bopping"
    RefusedTryAgain: Refusal text, Try again, Close
    RefusedClose: Refusal text, Close
```

## Reachable in code, but not covered by a UI test or a compared screenshot

"Covered" here means a Screens `capture` that is compared with a reference, or a UI test assertion. Unit tests are
named where they reach a state anyway.

- **"bopping" alone (states 1 and 2, before 2 s)**: no capture. The UI test asserts "bopping" only after Try again
  (`ScreensTests.swift:118-119`). The picture under the Second share sheet is looked at, never compared.
- **The Second share sheet (state 4)**: only the nightly `safari` job, the iOS Devices workflow and the live test
  reach it, through `lookAt`, never compared (`ScreensTests.swift:85-99`, `ios/UITests/LiveTests.swift:20-31`).
  There is no dark picture of today's look, and no picture of the iPad popover.
- **An answer between 2 and 15 s**, from `takingAWhile` to `handingOver`: unit test only
  (`ShareEntryTests.swift:172`). No UI test.
- **Try again ending in the Second share sheet**: unit test only (`ShareEntryTests.swift:235-244`). The UI test taps
  Try again and sees "bopping", nothing more (`ScreensTests.swift:118-119`).
- **Every refusal text but two**: only the give-up's text and Tidal's `notASourceMusicApp` are captured. These have
  no picture: `noConnection`, `lookFailed`, the generic text for an unknown code (with and without Try again),
  `appTooOld`, and the 13 other Close-only codes. Their texts are unit-tested (`ShareEntryTests.swift:200-266`).
- **Close**: no test taps it. Screens reaches the Share entry's screens through `ShareEntryForScreens`, whose Close
  does nothing (`ios/App/ShareEntryForScreens.swift:17-19`). `ShareViewController.close` runs in no test.
- **German**: no Share entry picture in German. The Share entry's tests launch with no `-AppleLanguages`
  (`ScreensTests.swift:140-145`), and every reference picture of it shows English. The German
  texts of Close, "taking a while" and the refusals are unit-tested (`ShareEntryTests.swift:254-297`).
- **Largest text size**: the nightly `largest-text` job takes the waiting, not-answering and refusal screens but
  compares nothing. The current reference set `4b05dbe` has no largest-text pictures. Older sets do, such as
  `references/ios/138e214ddce72d9c0b4967fb0839cd745b79ceee/ios-share-entry-waiting-largest-text-light.png`.
- **Reduce Motion** (record standing still outside a Screens run): no test.
- **Reading the share sheet's items on a device** (state 1): `SharedText.read` is unit-tested with built items
  (`ShareEntryTests.swift:316-332`). Through a real share sheet, only Safari's single link is exercised; no music
  app's share is.
- **boppin inside the Second share sheet**: listed there (screenshots of state 4), never tapped by a test. Inferred:
  sharing a short link to the Share entry again would make the Worker read the boppin.de link and hand back the
  same bop's short link (`looks.ts:175-178`). Untested.
