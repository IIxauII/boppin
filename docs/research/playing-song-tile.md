# Could an Android tile share the song that is playing?

Research for [#25](https://github.com/IIxauII/boppin/issues/25), part of the map in [#2](https://github.com/IIxauII/boppin/issues/2). Checked on 2026-11-30. Findings only: nothing here is a decision.

**Question.** A Quick Settings tile reads what is playing, makes the bop and opens the share sheet with the short link. Can it be built, how often would it share the right song, what does it ask of the person, and what do Google's rules say?

Every claim carries one label:

- **documented**: the OS vendor's, store's or App's own page says so, or the platform's source code does (Android 17: AOSP `frameworks/base` at `94b4c163`).
- **reported**: a third party says so, mostly open-source code or notes of apps that read media sessions. Linked at a commit. Their authors have no known stake in boppin; each describes their own app.
- **measured**: observed for this note from a server, never on a phone.
- **inferred** or **device**: reasoned from the above, or needs the check in [Device checklist](#device-checklist).

Nothing here was run on a phone.

## Answer in short

- **It can be built on every Android version the app supports (8 and up), with documented APIs throughout**: a tap on the tile opens a window of boppin's, and that window waits for the bop and opens the share sheet. Two open-source apps do nearly this: Song Tile and Soundalike.
- **The price is notification access.** There is no lighter permission that covers all Apps. boppin would read no notification, and can declare that it wants none, but Android's own dialog says the app can read messages, contacts and photos, reply to messages and answer calls. Last.fm has a 1-star review over that text.
- **The session often names the exact track.** Spotify puts `spotify:track:<id>` there (three independent readings), which today's paste takes as it is. Deezer, TIDAL, QQ Music and Apple Music put a track ID there by fewer reports, partly in conflict. YouTube Music puts none. Qobuz, Audiomack and Bandcamp are unknown.
- **Without an ID, title, artist and length are enough if the title keeps its version note**: 108 of 111 songs came back as the same ISRC, measured against Deezer only, so on the optimistic side. Cut the note off ("Live", "Sped Up") and of the 47 songs that had one, 9 came back right, 13 as another recording or master, 25 as nothing.
- **The Worker has no way in for title, artist and length.** The API settled in [#18](https://github.com/IIxauII/boppin/issues/18) takes a link, a `spotify:` URI or an ISRC, or gives Suggestions for words.
- **Google Play**: no declaration form for notification access was found. The full policy text names neither "notification listener" nor "notification access". The general rules apply: the feature must be in the store listing, the reason shown in the app first, a "no" respected.
- **The tile guidance** advises against tiles that launch an app. This one acts on what is playing and shows a window only for the wait; by the wording it is on the recommended side, but that is a reading, not a ruling.
- **iOS**: no supported way. Only Apple Music's own player can be read. It stays Android-only.

## What can be read

### What Android requires

- **documented**: `getActiveSessions` needs `MEDIA_CONTENT_CONTROL`, or "your app is an enabled notification listener". Controllers come "in priority order with the most important controller at index 0". [MediaSessionManager](https://developer.android.com/reference/android/media/session/MediaSessionManager)
- **documented**: `MEDIA_CONTENT_CONTROL` is "Not for use by third-party applications due to privacy of media consumption" ([Manifest.permission](https://developer.android.com/reference/android/Manifest.permission#MEDIA_CONTENT_CONTROL)); its protection level is `signature|privileged` ([source](https://android.googlesource.com/platform/frameworks/base/+/94b4c163b7dfe5ce3607f7bb8456f9573f7de57d/core/res/AndroidManifest.xml#7620)). API 37's `getActiveSessionsForPackage` asks for the same two things. (MediaSessionManager, above)
- **documented**: the check is only whether the calling package has an approved listener. It does not ask whether the listener is connected or ever gets a notification. [MediaSessionService.java](https://android.googlesource.com/platform/frameworks/base/+/94b4c163b7dfe5ce3607f7bb8456f9573f7de57d/services/core/java/com/android/server/media/MediaSessionService.java#941), [ManagedServices.java](https://android.googlesource.com/platform/frameworks/base/+/94b4c163b7dfe5ce3607f7bb8456f9573f7de57d/services/core/java/com/android/server/notification/ManagedServices.java#1173)
- **documented**: on Android 12 and up the listener can declare which notification types it gets by default: "An absent value means 'allow all types'. A present but empty value means 'allow no types'." A second key lists types it never wants, which then show as off and disabled in settings. [NotificationListenerService](https://developer.android.com/reference/android/service/notification/NotificationListenerService#META_DATA_DEFAULT_FILTER_TYPES)
- **inferred**: an empty listener that allows no types still passes the session check, since the two are separate in the source. **device**. Pano Scrobbler disables two of the four types ([manifest](https://github.com/kawaiiDango/pano-scrobbler/blob/661179f72e50d1d8550eee77b87c001011f9c4d3/composeApp/src/androidMain/AndroidManifest.xml#L150)).
- **reported**: an empty listener class is a common pattern: [Song Tile](https://github.com/Akintayo74/spotify-share-crab-apples/blob/2ccb9514e2b04e597d2c8b9668d190dffa573af1/README.md) ("proof of permission only"), [Soundalike](https://github.com/yassinsolim/soundalike/blob/0e356addfbd57adc4488fbf396969ea3d32bc7d1/android/README.md), [a Qobuz reader](https://github.com/TheRR-ctrl/Qbz-downloader-mobile/blob/116eeb2edfa4eb05b7c3b68ce270e4588cc7d457/app/src/main/java/com/qbdlx/mobile/QobuzListener.kt).
- **documented**: listeners don't work in a work profile, nor on low-RAM devices up to Android 10. (NotificationListenerService, above)

### What a session holds

**documented** ([MediaMetadata](https://developer.android.com/reference/android/media/MediaMetadata)):

- `METADATA_KEY_MEDIA_ID`: "This value is specific to the service providing the content. If used, this should be a persistent unique key for the underlying content." Optional, and its form is each App's own.
- `METADATA_KEY_MEDIA_URI`: "A Uri formatted String representing the content", API 26, also specific to the service.
- `METADATA_KEY_DURATION`: milliseconds; negative means unknown. Title, artist and album are plain text.
- **No key for an ISRC.**

### Per App

Package names are the readers'. "Today's paste" means `parseLink` at `bdcc496`, **measured** by running it on links built from such an ID. All of it needs the device check.

| App | What `MEDIA_ID` holds | Evidence | Today's paste with it |
|---|---|---|---|
| Spotify | `spotify:track:<22 chars>`; `spotify:episode:…`, `spotify:ad:…`, `spotify:local:…` for the rest | **reported**, read off phones by three: [Song Tile](https://github.com/Akintayo74/spotify-share-crab-apples/blob/2ccb9514e2b04e597d2c8b9668d190dffa573af1/README.md) (Aug 2026), [Soundalike](https://github.com/yassinsolim/soundalike/blob/0e356addfbd57adc4488fbf396969ea3d32bc7d1/android/README.md) (Spotify 9.2.0, Nov 2026), [spindroid](https://github.com/jollytoad/spindroid/blob/e7f85f64169e556b80105ac5d5df54d5178918d0/plans/media-session-metadata.md) (Android 14, 16 Nov 2026). [SuperLyric](https://github.com/HChenX/SuperLyric/blob/c616b5500e4ae48fb7bbe087b38d98a0bf926911/hooks-id/src/main/java/com/hchen/superlyric/provider/spotify/SpotifyIdentitySource.kt) notes older versions gave the bare ID | Takes the URI as it is; refuses episode, ad and local by name |
| Deezer | `0.<track id>`, a queue index before the ID | **reported** by two: [melisma](https://github.com/MelismaApp/melisma/blob/cbbccd878baf8bc9715d36bbf73f0c36431e21bf/app/src/main/java/com/melisma/app/media/NowPlaying.kt) ("read off real sessions"), [esp32-album-viewer](https://github.com/quentin-beaufort/esp32-album-viewer/blob/756c92e991edba5426a93a22ca71a7eda258aecb/android/app/src/main/java/io/github/quentinbeaufort/nowplaying/DeezerApi.kt) | Takes `deezer.com/track/<id>` |
| TIDAL | **Conflict**: `TRACK::<id>` (spindroid, above); the bare ID (melisma, above, and [garmin-tidal-remote](https://github.com/mfreuler/garmin-tidal-remote/blob/a8e6ee2bb8456684dc316779811fe635df09433d/docs/PHASE0.md), read through another route); nothing there, the ID is `PlaybackState.activeQueueItemId` ([tidal-discord-rich-presence](https://github.com/cszach/tidal-discord-rich-presence/blob/af07f83eccf9f15baeb014509a2fa320e04b8443/docs/decisions.md)) | **reported** | Takes `tidal.com/track/<id>` |
| QQ Music | The songmid, 14 characters | **reported** by one that calls it a form "we can be sure of": [MediaDuet](https://github.com/TIANLI0/MediaDuet/blob/96a3b661b8244ce063ae502a3601ea2ea24b497e/android/app/src/main/kotlin/app/mediaduet/handoff/Handoff.kt#L130) | Takes `y.qq.com/n/ryqq/songDetail/<mid>` |
| Apple Music | A numeric store ID | **reported** by [HyperMusicCover](https://github.com/zyl6932/HyperMusicCover/blob/2b0d65a69d6bf4ceb4a0d49c2ff6cb2e659618fa/app/src/main/java/com/os4/musiccover/lyrics/AppleLyrics.java) ("only a numeric store id"), from inside the App's process. A second key of Apple's own may hold it ([SuperLyric](https://github.com/HChenX/SuperLyric/blob/c616b5500e4ae48fb7bbe087b38d98a0bf926911/hooks-id/src/main/java/com/hchen/superlyric/provider/apple/AppleIdentitySource.kt)). Songs of the person's own library: unknown | Takes `music.apple.com/song/<id>`, with no country |
| YouTube Music | **Nothing** | **reported** null by two on phones ([athena](https://github.com/jacobrbryson/athena-core-api/blob/c8058e18cd3e82c976e3ec10cc211a3dc29c2207/docs/architecture/youtube-music.md), Android 17, 22 Nov 2026; [Live-AR-Fit](https://github.com/debasishdebs/Live-AR-Fit/blob/942fabe76f6634ca2d095a0de00c7d09d37ad07d/docs/superpowers/specs/2026-10-05-livefit-v1-design.md)) and by one from its code ([sb-companion](https://github.com/avi12/sb-companion/blob/a9e7b4afd3bb50f0d3fcf9f21307835394da6b8f/docs/research.html)). Two others assume a video ID ([Lrc-gui](https://github.com/qcom-toolbox/Lrc-gui-Android/blob/22ee70eaa289ad72da46a55da9aefa538d50bc73/app/src/main/java/io/github/qcomtoolbox/lrcgui/NowPlaying.kt#L34), [aa-lyrics](https://github.com/IAmCosmin-YT/aa-lyrics/blob/a349be5104451e03b677e74246b29145bcbd3bd9/core/src/main/kotlin/dev/lyricdrive/core/model/Track.kt), which lumps it with a look-alike) without a stated reading | Title, artist, album, length only |
| Amazon Music | An ASIN | **reported** (melisma, above) | Refused by name: not a source app |
| SoundCloud | `soundcloud:tracks:<number>` | **reported** (melisma, above) | No link can be built from the number; not a source app |
| Qobuz | Unknown. Title, artist, album and length are there | **reported** (the Qobuz reader, above); ID **device** | Not a source app |
| Audiomack, Bandcamp | Unknown | **device**. No source found that shows a value | Links hold names, not numbers, so an ID may not help |

- **documented** (Spotify): the `id` in Spotify's own broadcasts is "A Spotify URI for the track" (below). No App documents its session's `MEDIA_ID`.
- **inferred**: an App changes these forms without notice (Spotify did, TIDAL's reports differ), so a tile needs the title, artist and length as a second way for every App.

### Lighter ways, per App

Each needs no notification access, and each covers part of the Catalog:

- **Spotify's broadcasts** (**documented**): `com.spotify.music.metadatachanged` carries the URI, artist, album, track and length, readable by any app on the device. The feature is marked Beta, "may be disabled by the user", is off for new users by default, and no app can turn it on: the person sets Device Broadcast Status in Spotify. [Android media notifications](https://developer.spotify.com/documentation/android/tutorials/android-media-notifications). **reported**: it still works (Soundalike, above); a user reports gaps for podcasts and that a receiver declared in the manifest gets nothing ([Spotify Community](https://community.spotify.com/t5/Android/Android-14-Broadcast-Receiver-bugs/td-p/5950255)).
- **An App's media browser service** (**reported**): TIDAL accepts any app and its session can then be read (garmin-tidal-remote, above, which says no notification listener is needed); Deezer's is used the same way ([unison](https://github.com/LuckyTheCookie/unison/blob/af217e3446950de72771d24906530aa617b3e4ab/app/src/main/java/fr/lulu/unison/deezer/DeezerController.kt#L44)) and wakes the App. Spotify and YouTube Music refuse (Soundalike and athena, above).
- Spotify's own SDK needs an app registered with Spotify and the person's consent there (Soundalike, above). Not looked into.

## How right the song would be

**With an ID**: as right as a pasted link, which is what it becomes.

**With title, artist and length.** Read from the code:

- A fuzzy match needs the same normalised title, artists that match (the first-named one is enough) and lengths within 3 s (`src/lib/normalize.ts`). Notes for another performance ("Live", "Acoustic", "Sped Up") must match; notes for the same one ("Remastered 2011", "Radio Edit", "feat. …") are ignored.
- Without a length there is no fuzzy match. `METADATA_KEY_DURATION` may be missing.
- **This is already how a pasted Spotify link finds its ISRC**: Spotify's page gives title, artist, album and length but no ISRC, so the ISRC sources go by name (`src/apps/spotify.ts`, `src/isrc-sources.ts`). What the tile loses without an ID is the App's own link, which then is a fuzzy match or a search link too.
- `POST /api/v1/suggestions` takes words and ignores length. Its rows are a list for a person to pick from.

**measured** on 2026-11-30, from one server, with the repo's own Deezer code at `bdcc496` against Deezer's public API. 111 Deezer songs (40 from the chart; the rest from searches for live takes, remasters, acoustic, sped-up and slowed versions, remixes, covers, instrumentals). Each song's title, artist and length went in without its ISRC; what came out was compared with the ISRC. It was not run through the Worker, and the order of the ISRC sources after Deezer was not tried.

| What goes in | Same ISRC | Another ISRC | Nothing |
|---|---|---|---|
| Full title, artist, length | 108 | 2 | 1 |
| Title without its version note, artist, length | 72 | 14 | 25 |
| Full title and artist as words, first Suggestion | 99 | 12 | 0 |
| Title without its version note, as words, first Suggestion | 79 | 32 | 0 |

- 47 of the 111 have a version note Deezer keeps apart. Of those, with the note cut off and the length kept: 9 right, 13 another ISRC, 25 nothing. Three of the 13 are plainly another performance whose length is within 3 s (a live take and two acoustic ones turned into the studio recording); the others are other masters or mixes. All 8 sped-up or slowed songs came back as nothing, not as the original.
- Two answers with the full title were other ISRCs: one the same live recording on another release, one a remaster answered with an earlier release.
- **The sample flatters**: input and answer are both Deezer's, so spelling always agrees. As a second look, 80 songs from Apple's public search and its German top 40, full title, artist and length: 62 found, 18 not, among the top 40 4 not. Several of the 18 are little-known. Whether the 62 are right is not measured: Apple's public API gives no ISRC.

**What goes wrong, beyond the match**:

- **Ads**: Spotify marks them (`ADVERTISEMENT` = 1, `spotify:ad:`; spindroid, above). Free YouTube Music plays ads under the next song's name, with the ad's length ([Crosstune](https://github.com/astrovm/crosstune/blob/d7915a9db66a5868acb5589d7f0f516094d4eaa2/app/src/main/java/com/astrovm/crosstune/Playback.kt#L485)). **reported**
- **Podcasts, radio, videos**: they hold a session too. BBC Sounds puts the episode in the artist field and a placeholder in the length (spindroid). A browser tab or a game may hold one. The package name tells which App it is; a tile can keep to the Catalog's Apps. **reported**, **inferred**
- **Several sessions**: the list is in priority order (documented); readers take the first one that is playing, else the latest paused one ([Soundalike](https://github.com/yassinsolim/soundalike/blob/0e356addfbd57adc4488fbf396969ea3d32bc7d1/android/app/src/main/kotlin/app/yassin/soundalike/NowPlaying.kt#L91)). A song paused an hour ago can be what is shared.
- **Extra words**: Spotify adds " • …" to the artist (smart shuffle), others add the album; Pano Scrobbler cuts them App by App ([code](https://github.com/kawaiiDango/pano-scrobbler/blob/661179f72e50d1d8550eee77b87c001011f9c4d3/composeApp/src/androidMain/kotlin/com/arn/scrobble/media/MetadataTransforms.android.kt)). **reported**
- **Music on another device** (Spotify Connect): the phone holds no session, so "nothing playing" (Song Tile, above). **reported**
- **Between two songs** metadata can be half filled for a moment (athena, above). **reported**
- A cover by another artist is told apart by the artist; a re-recording by the same artist of the same length is not. **inferred**

## The tap itself

- **documented**: on Android 14 and up the `Intent` form of `startActivityAndCollapse` throws for apps that target it; the `PendingIntent` form (API 34) replaces it. Below 14 the `Intent` form is the way, and the app needs both. [TileService](https://developer.android.com/reference/android/service/quicksettings/TileService), [source](https://android.googlesource.com/platform/frameworks/base/+/94b4c163b7dfe5ce3607f7bb8456f9573f7de57d/core/java/android/service/quicksettings/TileService.java#426)
- **documented**: the exception that let a `TileService` start activities from the background is "Not applicable in Android 14 (API level 34) and higher", so a plain `startActivity` from the tile is out. [Background activity starts](https://developer.android.com/guide/components/activities/background-starts)
- **documented**: the system sends the tile's `PendingIntent` itself and only if it is for an activity and the panel is still open since the tap. Once the panel closes, the start is dropped ("Launching activity before click"). [CustomTile.java](https://android.googlesource.com/platform/frameworks/base/+/94b4c163b7dfe5ce3607f7bb8456f9573f7de57d/packages/SystemUI/src/com/android/systemui/qs/external/CustomTile.java#538)
- **inferred**: so the wait for the bop should not be in the tile. The tap opens boppin's own window at once (it may be see-through, as in the share flow), which is visible and may start the chooser when the bop is there. That is the share entry's screen of [#12](https://github.com/IIxauII/boppin/issues/12) with another input. The chooser itself could be the `PendingIntent`, but only with a link already in hand.
- **reported**: both open-source tiles start their own activity or the chat app this way, with both forms ([Soundalike](https://github.com/yassinsolim/soundalike/blob/0e356addfbd57adc4488fbf396969ea3d32bc7d1/android/app/src/main/kotlin/app/yassin/soundalike/QuickTile.kt), [Song Tile](https://github.com/Akintayo74/spotify-share-crab-apples/blob/2ccb9514e2b04e597d2c8b9668d190dffa573af1/app/src/main/java/me/akintayo/songtile/SongTileService.kt)). Song Tile asks Apple's search when the panel opens, so the answer is there before the tap; for boppin that would send what is playing without a tap.
- **documented**: from Android 13 `Tile.setActivityLaunchForClick` makes the system open the activity without asking the tile. [Tile](https://developer.android.com/reference/android/service/quicksettings/Tile#setActivityLaunchForClick(android.app.PendingIntent))
- **Locked phone**, **documented**: use `unlockAndRun` for an action that is unsafe while locked; a dialog doesn't show under the lock screen. [Quick Settings guide](https://developer.android.com/develop/ui/views/quicksettings-tiles). The system's own start dismisses the lock first (`startPendingIntentMaybeDismissingKeyguard`, CustomTile.java, above). **device**: whether the panel and tile can be used on a locked phone at all depends on the maker and the person's settings.
- **Taps**, **inferred**: swipe down, tile, then the share sheet as in #12 (conversation, Send), against two taps in most music apps before the system sheet and one on boppin. A tile far down in the panel costs a second swipe.

## What it asks of the person

1. **boppin's own explanation**, before Settings (see Play's rules).
2. **The notification access screen.** Android 11 and up can open the page for boppin alone (`ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS`), older versions the list of all apps. [Settings](https://developer.android.com/reference/android/provider/Settings#ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS). Then the switch, then a dialog. **documented** (Android 17's [strings](https://android.googlesource.com/platform/packages/apps/Settings/+/213829fb67f5e070029e0513a088f31bc8f5c1ed/res/values/strings.xml#9963); makers may word it differently): "Allow notification access for …? The … app will be able to: Read your notifications. It can read your notifications, including personal information such as contacts, messages, and photos. Reply to messages. It can reply to messages and take action on buttons in notifications, including snoozing or dismissing notifications and answering calls. Change settings. It can manage and activate Modes, and change related settings." boppin cannot change this text. Whether declaring no notification types changes it: **device**.
3. **Adding the tile.** Android 13 and up: `requestAddTileService` shows a system prompt with the app's name, label and icon; the app must be in the foreground, and the system may stop asking after denials. [StatusBarManager](https://developer.android.com/reference/android/app/StatusBarManager). Below 13: swipe down, edit, find the tile, drag it. (Quick Settings guide, above)

**reported**: Soundalike counts three taps for both steps on Android 13 and up.

| Android | What works |
|---|---|
| 8 to 10 | Tile and sessions. Access through the list of all apps, tile dragged in by hand. No access on low-RAM devices |
| 11, 12 | Access page for boppin alone. From 12, notification types can be declared away |
| 13 and up | Adding the tile by prompt |
| 14 and up | `PendingIntent` form required |
| 15 and up | One-time passwords are redacted from what listeners read ([behaviour changes](https://developer.android.com/about/versions/15/behavior-changes-all)). It is about notification content; session metadata is handed out unfiltered (**documented**, `getMetadata` in [MediaSessionRecord.java](https://android.googlesource.com/platform/frameworks/base/+/94b4c163b7dfe5ce3607f7bb8456f9573f7de57d/services/core/java/com/android/server/media/MediaSessionRecord.java#1251)), so it doesn't touch this use |

**Installs outside Play**:

- **documented**: notification access is one of the settings Android locks for an app from a downloaded or local file until the person picks "Allow restricted settings" in the app's info; installs through a preinstalled store are exempt ([EnhancedConfirmationService.java](https://android.googlesource.com/platform/packages/modules/Permission/+/1093eca7407576c72e51b1a88550ee0667a6e5dc/service/java/com/android/ecm/EnhancedConfirmationService.java#193), [Android Help](https://support.google.com/android/answer/12623953?hl=en)). So it touches test builds sent as a file, not the Play app.
- **documented**: Play Protect blocks installs from browsers, messengers and file managers "in select markets" when the app declares a notification listener. Its examples of allowed uses (wearables, aggregating notifications, showing them elsewhere) do not include reading what is playing; "Apps that access notification content without explicit user consent" are disallowed. [Play Protect guidance](https://developers.google.com/android/play-protect/warning-dev-guidance). Declaring the listener brings this on for every build, whether the tile is used or not. Whether Germany is among the markets was not found.
- Advanced Protection's and work policies' effect on listeners: not found.

## Google Play's rules

- **Declaration form**: **none found for notification access.** The whole [Developer Program Policy](https://support.google.com/googleplay/android-developer/answer/17190352?hl=en) (effective 29 October 2026), the [permissions policy](https://support.google.com/googleplay/android-developer/answer/9888170?hl=en) and its [preview for 2027](https://support.google.com/googleplay/android-developer/answer/16909972?hl=en) were searched as text: no "notification listener", no "notification access", no permission of that name. The [declaration form's page](https://support.google.com/googleplay/android-developer/answer/9214102?hl=en) gives SMS and Call Log as examples and publishes no full list. So: not listed, and that is not a "no". Play Console shows the form when a bundle needs one; only an upload shows it. **device** in that sense.
- **Restricted permissions**, **documented**: "permissions that are designated as Dangerous, Special, Signature, or as documented below"; data behind them "is considered as personal and sensitive user data". (Permissions policy, above.) **Reading**: the listener is declared with a signature-level permission and granted under special app access, so treat what is playing as such data. The page does not say it in words.
- **documented**, same page: only permissions "necessary to implement current features or services in your app that are promoted in your Google Play listing", asked "in context"; a "no" is respected and the app stays usable. **Reading**: the listing has to mention the tile, and the share entry is the alternative a "no" falls back to.
- **Prominent disclosure**, **documented**: required where access "may not be within the reasonable expectation of the user"; then in the app, in normal use, saying what is read and how it is used, right before the request, with an affirmative consent; not in a privacy policy alone. [User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en). The [best practices](https://support.google.com/googleplay/android-developer/answer/11150561?hl=en) ask for a separate disclosure for accessibility, background location and package visibility; they don't name notification access. Android's own guide for special permissions asks for an explanation with a way to say no ([Request special permissions](https://developer.android.com/training/permissions/requesting-special)). **Reading**: reading only on a tap fits the expectation; a disclosure screen costs little and covers the stricter reading.
- **Review experience**: no report of a rejection over reading media sessions, and no rule naming it, was found. Listed on Play on 2026-11-30 and using notification access for it: [Pano Scrobbler](https://play.google.com/store/apps/details?id=com.arn.scrobble&hl=en), [Crosstune](https://play.google.com/store/apps/details?id=com.astrovm.crosstune&hl=en), [Last.fm](https://play.google.com/store/apps/details?id=fm.last.android&hl=en) (the last by a review, below).

**Data safety form**, against the answers of [#23](https://github.com/IIxauII/boppin/issues/23). "Collect" means sent off the device; what stays on it is not declared. [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)

- **With an ID**: the tile sends a song's address, as a shared link does. **Reading**: "Other user-generated content, ephemeral" still fits, or "Other actions", since nobody typed or shared it. No ruling found.
- **With title, artist and length**: sent as a search, it meets "In-app search history" as #23 declares it, traces included. **Reading**.
- What similar apps declare: Crosstune "Other user-generated content" and "Other actions"; Last.fm "Music files", "Installed apps" and more; Pano Scrobbler nothing about what is played. ([Crosstune](https://play.google.com/store/apps/datasafety?id=com.astrovm.crosstune&hl=en), [Last.fm](https://play.google.com/store/apps/datasafety?id=fm.last.android&hl=en), [Pano](https://play.google.com/store/apps/datasafety?id=com.arn.scrobble&hl=en); each developer's own statement.) They disagree, so they settle nothing.
- "Installed apps" would come in only if the names of the Apps with a session were sent. They need not be.
- The privacy page gains a paragraph: what notification access is used for, that no notification is read, that what is playing is read on a tap and sent to make the bop. Crosstune's [policy](https://crosstune.cc/privacy/) has such a paragraph.

## Google's tile guidance

**documented** ([Quick Settings guide](https://developer.android.com/develop/ui/views/quicksettings-tiles)):

- For: "specific functionalities that you expect users to either access often or need fast access to"; "quickly start a workout session" is the good example.
- Against: "Avoid using tiles to launch an app. Use an app shortcut or a standard launcher instead", one-time actions, tiles that only display information.
- "Once your app receives a callback to `onClick()`, it can launch a dialog or activity, trigger background work, or change the state of your tile." "If your app requires significant user interaction, the app should launch an activity only as a last resort."

**Reading**: this tile does one action on the present state and needs no interaction inside boppin, so it is not a tile that only launches an app. The sentence would fit a tile that opens boppin's main screen, which is what it falls back to without access. Showing the song's title on the tile makes it more than a launcher, and reads the session each time the panel opens (on the phone only). It is design guidance: no Play rule that enforces it was found, and Shazam has shipped a tile for naming a song for years ([Shazam guide](https://support.apple.com/en-euro/guide/shazam/aside/devfb19b8427/web)).

## iOS

**No supported way to read another app's playing song.** It stays Android-only.

- **documented**: `MPNowPlayingInfoCenter` is "An object for setting the Now Playing information for media that your app plays". [Apple](https://developer.apple.com/documentation/mediaplayer/mpnowplayinginfocenter)
- **documented**: iOS 27's new Now Playing framework publishes an app's own sessions, local or remote; its overview lists nothing that reads another app's. [Now Playing](https://developer.apple.com/documentation/nowplaying)
- **documented**: `systemMusicPlayer` (and MusicKit's `SystemMusicPlayer`) shares the **Music app's** now-playing item. Apple Music only. [systemMusicPlayer](https://developer.apple.com/documentation/mediaplayer/mpmusicplayercontroller/systemmusicplayer)
- **reported**: developers there found no way to another app's song ([Apple Developer Forums 9857](https://developer.apple.com/forums/thread/9857), 2015, no Apple answer). MediaRemote, the private framework that could, is barred: "Apps may only use public APIs" (2.5.1, [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), **documented**).
- **documented**: ShazamKit names a song from captured sound, so from the microphone. [SHManagedSession](https://developer.apple.com/documentation/shazamkit/shmanagedsession). It listens to the room, not to the App; music in headphones is not there to hear (**inferred**).
- **documented**: a Control Center control runs the app's own App Intent. It gives a place for a button, no data from other apps. [Controls](https://developer.apple.com/documentation/widgetkit/creating-controls-to-perform-actions-across-the-system)

## Other apps that do this

| App | What it does | How it words the permission |
|---|---|---|
| [Song Tile](https://github.com/Akintayo74/spotify-share-crab-apples/blob/2ccb9514e2b04e597d2c8b9668d190dffa573af1/README.md) (open source, not on Play as far as its README says) | The closest: a tile that sends what Spotify plays to one WhatsApp chat as a Spotify or Apple Music link. Apple matches need the same title, artist and length within 3 s | A setup screen; "the listener component is empty and reads nothing from your notifications, it exists purely as proof of permission" (README) |
| [Soundalike](https://github.com/yassinsolim/soundalike/blob/0e356addfbd57adc4488fbf396969ea3d32bc7d1/android/app/src/main/kotlin/app/yassin/soundalike/ui/GuideScreen.kt) (open source) | A tile that opens a sheet for the playing song. Recommends access plus tile as the default | "Android shows the playing song only to apps with notification access. Soundalike uses it to read the song's title and artist from your music app; it does not read your notifications." |
| [Pano Scrobbler](https://github.com/kawaiiDango/pano-scrobbler/blob/661179f72e50d1d8550eee77b87c001011f9c4d3/composeApp/src/commonMain/composeResources/values/strings.xml#L131) (Play) | Logs what is played | "Grant notification access": "Needed to retrieve music metadata. No non-music notifications are read" |
| [Crosstune](https://crosstune.cc/privacy/) (Play, open source) | A link converter, like boppin. Its tiles open a copied link and the playing song's lyrics; it reads sessions for lyrics and its player, and offers no tile that shares | "Let lyrics follow your music"; a guide to each step, Restricted setting included ([README](https://github.com/astrovm/crosstune/blob/d7915a9db66a5868acb5589d7f0f516094d4eaa2/README.md), [strings](https://github.com/astrovm/crosstune/blob/d7915a9db66a5868acb5589d7f0f516094d4eaa2/app/src/main/res/values/strings.xml#L492)) |
| [Home Assistant](https://companion.home-assistant.io/docs/core/sensors) (Play) | A sensor of all sessions, media ID included | "requires notification permissions in order to be enabled" |
| [AirLyrics](https://f-droid.org/en/packages/com.andsi.airlyrics/) (F-Droid) | Floating lyrics | "Notification access is used on-device for media detection" |
| [Last.fm](https://play.google.com/store/apps/details?id=fm.last.android&hl=en) (Play) | Logs what is played; its wording in the app was not found | A 1-star review of 6 November 2026, marked helpful by 9: "its started to ask for notifications access with very disturbing way", quoting Android's dialog. The reviewer gave 5 stars in 2025 |

None found makes a link that opens in every music app from a tile.

## Device checklist

A debug build with an empty listener, the tile, and a screen that prints every key of every active session.

1. For each of the 11 Apps, playing and paused: `MEDIA_ID`, `MEDIA_URI`, title, artist, album, length, `activeQueueItemId`, and any key of the App's own. Settles TIDAL's conflict and Qobuz, Audiomack, Bandcamp, Apple Music and YouTube Music.
2. The same for a live take, a remaster, a sped-up version and a song with a guest artist: does the title keep its version note, App by App?
3. Apple Music: a catalogue song, a song from the person's library, and a song not sold in the phone's country.
4. Free tiers: an ad in Spotify, YouTube Music and Deezer; a podcast in Spotify; a video in YouTube and in a browser tab; two Apps with one paused; Spotify Connect and Cast.
5. The listener with no notification types declared (Android 12 and up): does `getActiveSessions` still answer, what does the settings page show, and does the dialog's text change?
6. Tile to window to chooser on Android 8, 13, 14, 16 and 17, on a Pixel and a Samsung: does the panel close, does the chooser look as in #12, does a wait of 15 s hold?
7. Locked phone: is the tile there, does a tap ask to unlock, does the window open after it?
8. The whole first setup, timed and counted, on Android 8, 12 and 17, with Play and with a file install (Restricted setting).
9. Access revoked, tile kept: what the tap does. After an update and after a reboot: does access hold?
10. An internal-test upload to Play Console with the listener declared: does a declaration form appear?
11. Spotify's broadcast with Device Broadcast Status on, and the media browser route to TIDAL and Deezer: what each gives without notification access.

## Questions this leaves for the owner

- **Is notification access worth asking for** in an app whose privacy story is that it keeps nothing? The text Android shows is out of boppin's hands.
- **If yes, in v1 or later?** The share flow doesn't depend on it. Declaring the listener also puts installs by file under Play Protect's and Android's extra checks, for everybody.
- **Which Apps at first**: those with an ID (Spotify for certain, Deezer, TIDAL, QQ Music and Apple Music if the device check holds), or all of them by title, artist and length?
- **A new way in to the Worker** for title, artist, album and length, with the fuzzy match as its gate? Without it YouTube Music and the non-source Apps can't be served except by a list of Suggestions. It would also make a song from Amazon Music, SoundCloud and Qobuz shareable, which #12 left out.
- **When the match is only fuzzy**: send straight through as in #12, or show the song first? #12 chose straight through because a shared link rarely gives a wrong song. That reason holds with an ID and less without one.
- **Does the tile show the song's title** (a session read each time the panel opens, on the phone only), and does anything go to the Worker before the tap?
- **A Spotify-only tile over its broadcast** needs no permission and asks the person for a switch in Spotify instead. Is that a smaller first step worth having?
