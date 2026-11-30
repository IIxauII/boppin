# What each music app's share sheet hands over on iOS and Android

Research for issue #3 (map: #2). Checked on 2026-11-30. Findings only: nothing here is a decision.

Every claim carries one label:

- **documented**: the app's or the OS vendor's own page says so.
- **reported**: a third party says so (forum post, article, open-source code that parses the payload). The date is the report's.
- **measured**: observed for this note, from a server (a redirect chain, or a link run through `parseLink`). Never on a phone.
- **device**: no usable evidence. Needs the check in [Device checklist](#device-checklist).

No claim in this note was checked on a phone. Everything about what a share entry is actually handed (item types, the text around the link, tap counts) is reported at best.

## Answer in short

- **The payload is a string with one https link in it, on both platforms.** On Android it is an `ACTION_SEND` intent of type `text/plain` with the string in `EXTRA_TEXT`. On iOS it is a URL item, a text item, or both. No evidence of an image or a file for a plain song share in any App.
- **Often there are words before the link.** Amazon Music (`Check out <title> by <artist> on Amazon Music` + newline + link), Qobuz (`Listen to <title> by <artist> on Qobuz <link>`), Deezer, QQ Music and at times Spotify (`<title> by <artist>` + newline + link). `parseLink` already takes the first http(s) link out of text.
- **Most Apps show their own share screen first.** The system sheet is one tap further, behind "More" (Spotify, Deezer, SoundCloud, Qobuz) or "Share with other apps" (YouTube Music). Apple Music opens the system sheet directly. For TIDAL, Audiomack, Bandcamp, Amazon Music and QQ Music the route is not known.
- **Nothing found lets an App keep one third-party entry out** once the system sheet is open. On iOS an app cannot exclude other apps' extensions (Apple engineer's statement). On Android it technically can (`EXTRA_EXCLUDE_COMPONENTS`), and no evidence any of these Apps does. The real risks are an own share screen with no route to the system sheet (open for QQ Music) and where the entry ranks in the sheet.
- **`parseLink` already takes what 7 of the 8 source apps share**, including the short links `spotify.link` and `link.deezer.com/s/…`. The gaps:
  - QQ Music's share link `c6.y.qq.com/base/fcgi-bin/u?__=<code>` is refused as an unknown site. It is the only link the QQ Music apps are known to share.
  - Amazon Music, SoundCloud and Qobuz links are recognised and refused by name, as today on the web.
  - Smaller: QQ Music links with only a numeric `songid`, and `soundcloud.app.goo.gl`.

## What a share entry gets, by platform

### iOS

- **documented**: An app shares by presenting `UIActivityViewController` with "the data objects on which the view controller should act". [UIActivityViewController](https://developer.apple.com/documentation/uikit/uiactivityviewcontroller)
- **documented**: A share extension is offered only when its `NSExtensionActivationRule` matches the attachments the host app provides. The keys that matter here: `NSExtensionActivationSupportsWebURLWithMaxCount` and `NSExtensionActivationSupportsText`. [App Extension Programming Guide](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/ExtensionScenarios.html), [App Extension Keys](https://developer.apple.com/library/archive/documentation/General/Reference/InfoPlistKeyReference/Articles/AppExtensionKeys.html)
- **documented**: With activation dictionary version 1 (the default) the extension appears "only when the app extension handles all of the asset types being offered"; with `NSExtensionActivationDictionaryVersion` 2, when it handles "at least one". So an extension that declares only web URLs is hidden when an App also offers text or an image. (App Extension Keys, above)
- **documented**: `TRUEPREDICATE` as the rule is for development only: "If any app extensions in your containing app include the string TRUEPREDICATE, the app will be rejected." (Programming Guide, above)
- **documented**: An app cannot hide another app's extension: "Apps can only exclude the built-in system activity types […] and are not allowed to exclude extension activities that come from other apps." Apple Frameworks Engineer, Aug 2021. [Apple Developer Forums 115735](https://developer.apple.com/forums/thread/115735). The newer `excludedActivitySectionTypes` (iOS 18) has one value, `peopleSuggestions`. [UIActivitySectionTypes](https://developer.apple.com/documentation/uikit/uiactivitysectiontypes)
- **documented**: The person orders the apps row themselves: swipe the row, More, Edit, then add to Favorites and reorder. [iPhone User Guide, Customize sharing options (iOS 26)](https://support.apple.com/en-is/guide/iphone/iphc572ca489/26/ios/26)
- **reported** (Jan to Mar 2023): an extension declaring web URL max count 1 showed up for songs shared from Spotify and from Apple Music, but not for an Apple Music playlist, which needed max count 3. [Stack Overflow 75050131](https://stackoverflow.com/questions/75050131/ios-shareextension-is-not-availible-for-all-types-webcontents)
- **reported** (Jul 2026, iOS 26.5, no Apple reply): max counts are not enforced exactly; an extension with image max count 4 was offered for up to 6 images. [Apple Developer Forums 838151](https://developer.apple.com/forums/thread/838151)
- **reported** (Nov 2026): a shipping open-source share extension for Spotify and Apple Music links declares `NSExtensionActivationSupportsText` plus `NSExtensionActivationSupportsWebURLWithMaxCount` 1, reads `public.url` first and `public.plain-text` second, with the comment "Spotify shares a URL (sometimes text with "Title by Artist"); Music shares a URL." [soundalike ShareViewController.swift](https://github.com/yassinsolim/soundalike/blob/main/ios/ShareExtension/ShareViewController.swift), [Info.plist](https://github.com/yassinsolim/soundalike/blob/main/ios/ShareExtension/Info.plist)

### Android

- **documented**: Sharing is an `ACTION_SEND` intent; for text the type is `text/plain` and the text is in `EXTRA_TEXT`, optionally with `EXTRA_SUBJECT` and `EXTRA_TITLE`. [Send simple data to other apps](https://developer.android.com/training/sharing/send)
- **documented**: An activity with an intent filter for `android.intent.action.SEND`, category `DEFAULT` and `text/plain` "is listed as an option in the Android Sharesheet or intent resolver". [Receive simple data from other apps](https://developer.android.com/training/sharing/receive)
- **documented**: Google tells apps: "Don't display your app's own list of share targets or create your own Sharesheet variations." Most Apps here do it anyway (see the table). (Send, above)
- **documented**: A sharing app can remove targets with `EXTRA_EXCLUDE_COMPONENTS`; the guidance is "Only do this to remove targets you have control over." (Send, above)
- **documented**: The sheet's order is the system's ("uses a consistent ranking"); an app can add itself to the Direct Share row by publishing Sharing Shortcuts. [Provide Direct Share targets](https://developer.android.com/training/sharing/direct-share-targets)
- **documented**: "Take extra care to check incoming data: the wrong MIME type might be set". (Receive, above)

## Per App

Taps are counted from a song on screen to the system sheet being open. "Own screen" means the App shows its own list of targets first.

| App | Own screen first | Taps to the system sheet | What is handed over | Shared link |
|---|---|---|---|---|
| Spotify | Yes (reported) | Android: 2 from Now Playing, 3 from a song's menu (reported). iOS: device | Link, at times `<title> by <artist>` before it (reported) | `open.spotify.com/track/<id>?si=…`; at times `spotify.link/<code>` |
| Apple Music | No (reported) | 2 (reported) | iOS: a URL (reported). Android: device | `music.apple.com/<cc>/album/<slug>/<album id>?i=<song id>` |
| Deezer | Yes (documented) | Android: 2 (reported). iOS: device | Words, then the link (reported, wording varies) | `link.deezer.com/s/<code>` |
| YouTube Music | Yes (reported) | 3 from a song's menu (reported) | device | `music.youtube.com/watch?v=<id>&si=…` |
| TIDAL | Probably (reported) | device | device | `tidal.com/track/<id>/u` |
| Audiomack | device | device | device | `audiomack.com/<artist>/song/<slug>?share-user-id=<n>` |
| QQ Music | Yes (reported) | device: no route to the system sheet is confirmed | Words, then the link (reported) | `c6.y.qq.com/base/fcgi-bin/u?__=<code>` |
| Bandcamp | device | device | device | `<artist>.bandcamp.com/track/<slug>` |
| Amazon Music | device | device | `Check out <title> by <artist> on Amazon Music` + newline + link (reported) | `music.amazon.<tld>/albums/<ASIN>?trackAsin=<ASIN>&…` or `/tracks/<ASIN>?…` |
| SoundCloud | Yes (documented) | device, probably 2 | device | `on.soundcloud.com/<code>` |
| Qobuz | Yes (reported, 2023) | device | `Listen to <title> by <artist> on Qobuz <link>` (reported) | `open.qobuz.com/track/<id>` |

### Spotify

- **documented**: Sharing is the song's menu, then Share, then "To social or messaging apps", "By copying a link" or "With a Spotify code". The page does not name the system sheet. [Share from Spotify](https://support.spotify.com/us/article/share-from-spotify/)
- **reported** (a Spotify Community moderator, undated): "Spotify currently uses a custom share sheet UI for the iOS app." [Spotify Community 1134667](https://community.spotify.com/t5/iOS-iPhone-iPad/When-will-the-standard-iOS-share-sheet-UI-be-implemented-in-the/td-p/1134667)
- **reported** (Nov 2026, Spotify for Android 9.2.0 on a real device): the system sheet is behind "More": share icon, More from Now Playing (2 taps); menu, Share, More from a song's menu (3 taps). [soundalike android/README.md](https://github.com/yassinsolim/soundalike/blob/main/android/README.md)
- **reported**: On iOS the same "More" step leads to the system sheet (an app developer's post, seen only as a search excerpt; the page refused to load). [SongPort post](https://buymeacoffee.com/jonasdenil/the-songport-iphone-app-well-beta)
- **reported**: What reaches the entry changed over time.
  - Android, 2021: `Here's a song for you… <title> by <artist>` + newline + link, parsed by a third-party receiver. [CarDashboard IntentHandler.kt](https://github.com/rayoz12/CarDashboard/blob/master/CarDashboardClientV2/app/src/main/java/me/rytek/cardashboardclientv2/IntentHandler.kt)
  - iOS, 2021 (app 8.6.20): a developer reports the new share menu sends "a text field rather than a URL". No answer from Spotify. [Spotify Community 5194921](https://community.spotify.com/t5/Spotify-for-Developers/4-23-update-iOS-app-extensions-broken/m-p/5194921)
  - Both, Nov 2026: a URL, sometimes `<title> by <artist>` + newline + link (soundalike, above, and its [SharedLinkTest.kt](https://github.com/yassinsolim/soundalike/blob/main/android/core/src/test/kotlin/app/yassin/soundalike/core/SharedLinkTest.kt)).
- **reported**: The link is `https://open.spotify.com/track/<22 chars>?si=<token>`. Older ones add `&context=spotify:…`. [Spotify Community 5385060](https://community.spotify.com/t5/Android/Shared-links-doesn-t-work/m-p/5655083). People there describe `si` as a token that identifies who shared; Spotify does not document it. [Spotify Community 7270226](https://community.spotify.com/t5/Social-Random/Option-to-disable-quot-si-quot-tracking-parameters-in-shared/td-p/7270226)
- **reported** (late 2023): for some people the default Android share gave `https://spotify.link/<code>` while sharing to a named app gave the long link; the same on iOS. Whether the apps still do this in 2026 is not known: **device**. (Spotify Community 5385060, above)
- **documented**: `spotify.link` is Spotify's Branch domain ("Spotify partners with Branch for mobile install attribution"). [Spotify Android content linking](https://developer.spotify.com/documentation/android/tutorials/content-linking)
- **measured**: `https://spotify.link/<code>` (a code from [Spotify Community 5650404](https://community.spotify.com/t5/Spotify-for-Developers/Give-us-an-endpoint-to-decode-new-shortened-share-links/m-p/5650404)) still works. With curl's default user agent it answers 200 with an HTML page that contains `https://open.spotify.com/track/<id>?si=…&utm_source=copy-link&utm_medium=copy-link&nd=1&_branch_match_id=…`. With an iPhone Safari user agent it answers 307 to `https://spotify.app.link/<code>?_p=…`.

### Apple Music

- **reported** (2019, iOS): the song's menu, then "Share Song…", opens the system sheet. [MacRumors](https://www.macrumors.com/how-to/share-songs-apple-music/)
- **reported** (2020): the same steps on Android: the menu, Share, then "Choose a messaging app, social platform or Copy". [RouteNote](https://routenote.com/blog/how-to-share-songs-albums-artists-and-playlists-on-apple-music/)
- **documented** (Apple Media Engineer, Oct 2021): "The URL pattern when sharing a song currently links to the album page, with the song selected. The ID of the specific track is indicated by the `i` query parameter", for example `https://music.apple.com/us/album/take-on-me-1985-12-mix-2015-remastered/1035047659?i=1035048414`. [Apple Developer Forums 693156](https://developer.apple.com/forums/thread/693156)
- **reported**: On iOS a song arrives as one URL item (Stack Overflow 75050131 and soundalike, both above).
- **device**: the Android payload (type, text around the link), and whether any current version shares the `music.apple.com/<cc>/song/<slug>/<id>` form. No source shows the share action giving a short link such as `apple.co`.

### Deezer

- **documented**: The Share icon opens Deezer's own "Share options menu" with installed apps, SMS and "Copy to clipboard", on iOS and Android. [Share Deezer Content](https://support.deezer.com/hc/en-gb/articles/115004247825-Share-Deezer-Content)
- **reported** (Oct 2026, Android): a third-party target is reached by "Share → More". [lms-deezer-links](https://github.com/Eugene-SP/lms-deezer-links)
- **reported**: words come before the link, and reports differ on the wording (`Listen to <name> on Deezer! <link>` in one parser's test). The track wording is **device**. [EngineX-OS deezer.go](https://github.com/Cd1s/EngineX-OS/blob/HEAD/cmd/enginex-relay/deezer.go)
- **reported**: the link changed from `dzr.page.link/…` to `link.deezer.com/s/…` by June 2025. [streamrip issue 865](https://github.com/nathom/streamrip/issues/865)
- **documented**: the old `deezer.page.link` and `dzr.page.link` links were Firebase Dynamic Links, shut down on 2025-08-25. [Firebase Dynamic Links FAQ](https://firebase.google.com/support/dynamic-links-faq)
- **measured**: `https://link.deezer.com/s/<21 chars>` answers 301 to `https://link.deezer.com/?awf=…&dest=…` (no path), which answers 301 to `https://www.deezer.com/track/<id>?host=<n>&utm_campaign=clipboard-generic&utm_source=user_sharing&utm_content=track-<id>&deferredFl=1&universal_link=1`. No HTML step.
- **reported**: `host` is the sharer's user ID. [Deezer Share Fix add-on](https://addons.mozilla.org/en-US/firefox/addon/deezer-share-fix/)

### YouTube Music

- **documented**: the menu, then Share, gives "a pop-up of sharing options" or the link to copy. [YouTube Music Help](https://support.google.com/youtubemusic/answer/9198182?hl=en)
- **reported** (Mar 2024): the pop-up is the app's own: a row of about five targets, "Copy link" and "Share with other apps", which opens the system sheet. iOS got it first, then Android. [9to5Google](https://9to5google.com/2024/03/31/youtube-music-share-redesign/)
- **reported** (Dec 2024): the link is `https://music.youtube.com/watch?v=<11 chars>&si=<token>`, with `&t=<seconds>` when "Start at" is on. [9to5Google](https://9to5google.com/2024/12/08/youtube-music-timestamp-sharing)
- **reported**: older shares, and the offline share path on Android (Nov 2026), use `&feature=share` in place of `&si=`. [morphe-patches PR 4755](https://github.com/MorpheApp/morphe-patches/pull/4755)
- **device**: item types and any text. No evidence the share action ever gives a `youtu.be` link.

### TIDAL

- **documented** (Mar 2026): "copy a link from the share menu from the now playing screen, album page, or artist page". [TIDAL Support](https://support.tidal.com/hc/en-us/articles/23553629074193-Sharing-music-links-across-streaming-platforms)
- **reported**: the link was `tidal.com/browse/track/<id>?u` (2024), then without `/browse/` (2025), and is `https://tidal.com/track/<id>/u` in Oct 2026. [talkandroid](https://www.talkandroid.com/441233-tidal-easy-to-share/), [bug report quoting share-menu links](https://github.com/PEKKA1117/spotify-player-but-for-tidal/blob/HEAD/docs/specs/0004-queue-and-controls.md)
- **measured**: `https://tidal.com/track/<id>/u` answers 200. No tracking parameters in any example found. `tidal.link` is a Bitly domain; no evidence the apps share it.
- **device**: the share screen, its route to the system sheet, the payload.

### Audiomack

- **reported** (Dec 2025): the Share icon, or the menu, offers "Copy Link". [third-party guide](https://www.qqtube.com/blog/how-to-get-your-audiomack-link)
- **reported**: the link is `https://audiomack.com/<artist>/song/<slug>?share-user-id=<number>`. The number looks like the sharer's account. [urlscan result](https://urlscan.io/result/019f7105-d065-761f-902e-31db432b8ea8)
- **measured**: such a link answers 200 without a redirect. `audiomack.app.link` exists (a Branch domain); no evidence the share action uses it.
- **device**: the share screen, the route to the system sheet, the payload. No Audiomack help page on sharing was found.

### QQ Music

- **reported** (2021, 2024): the song's menu, then 分享, opens QQ Music's own panel with 复制链接 (copy link) and targets such as Weibo. [zol.com.cn guide](https://app.zol.com.cn/jiqiao/125605.html), [Baidu Jingyan guide](https://jingyan.baidu.com/article/afd8f4de404fa975e286e9f4.html)
- **device**: whether that panel has any route to the system sheet. If it has none, a share entry never sees a QQ Music song and Copy link plus the Paste box is the only way in.
- **reported**: the copied text has words around the link, such as `<artist>《<title>》 <link> @QQ音乐`. [README quoting one](https://github.com/hktalent/51Pwn-Platform/blob/HEAD/README.md)
- **measured**: the shared link is `https://c6.y.qq.com/base/fcgi-bin/u?__=<12 chars>` (codes from public READMEs, such as [musicfree-plugins](https://github.com/qwerwhr/musicfree-plugins)). GET answers 302; HEAD answers 500. It lands on `https://i.y.qq.com/v8/playsong.html?…` in three forms:
  - from Android: `…appshare=android_qq…&songmid=<mid>&type=0`
  - from iOS: `…appshare=iphone…&songid=&songmid=<mid>…`
  - from a QR-code share: `…ADTAG=erweimashare…&songid=<number>…`, with no `songmid`
- **measured**: the landing link carries `hosteuin=<token>`, which looks like the sharer's identity. Never log it.
- **measured**: `i.y.qq.com/v8/playsong.html?songid=<number>` answers 302 to `https://i2.y.qq.com/n3/other/pages/playsong/index.html?songid=<number>&songtype=0`, whose HTML holds the song's mid.

### Bandcamp

- **reported**: the link is `https://<artist>.bandcamp.com/track/<slug>`. [yt-dlp bandcamp.py](https://github.com/yt-dlp/yt-dlp/blob/master/yt_dlp/extractor/bandcamp.py)
- **documented** (May 2026): Bandcamp no longer supports custom domains and redirects the existing ones. [Bandcamp Help](https://get.bandcamp.help/en/articles/15263102-how-do-i-set-up-a-custom-domain-on-bandcamp)
- **measured**: a custom-domain track link answers 303 to its `<artist>.bandcamp.com/track/<slug>` link.
- **device**: everything about the app's Share: own screen or system sheet, the payload, and whether a song played from an album shares the album's link.

### Amazon Music

- **documented**: links under Share hold the ASIN after `artists/`, `trackAsin=` or `albums/`. [Amazon Music for Artists FAQ](https://artists.amazonmusic.com/faqs), [Amazon Music web API](https://developer.amazon.com/docs/music/API_web_track.html)
- **reported** (2020 to 2024, platform not stated): the shared text is `Check out <title> by <artist> on Amazon Music` + newline + `https://music.amazon.com/albums/<album ASIN>?trackAsin=<track ASIN>&do=play&ref=dm_sh_<code>`. [example](https://github.com/Kilian/f.lux-indicator-applet/issues/81)
- **reported** (2026): a second form, `https://music.amazon.com/tracks/<ASIN>?marketplaceId=<id>&musicTerritory=<CC>&ref=dm_sh_<code>`. [example](https://github.com/spotbye/Flacora/issues/366)
- **reported**: the host follows the store: `music.amazon.de`, `.it`, `.co.uk`, `.co.jp` and others. [MusicBrainz URLCleanup.js](https://github.com/metabrainz/musicbrainz-server/blob/master/root/static/scripts/edit/URLCleanup.js)
- **measured**: both forms answer 200 without a redirect. No shared song link on `amzn.to` or `a.co` was found.
- **device**: whether Share opens the system sheet directly, and the item types.

### SoundCloud

- **documented** (Nov 2026): the Share icon opens SoundCloud's own screen: "Messaging bubbles (iOS only)", "Message", "Link, QR code, SMS, Whatsapp, Social media, And more". [SoundCloud Help](https://help.soundcloud.com/hc/en-us/articles/115003452667-Sharing-a-public-track-or-playlist-within-SoundCloud)
- **documented** (Jan 2023): SoundCloud's API resolves `on.soundcloud.com` urls. [SoundCloud API release notes](https://github.com/soundcloud/api/releases/tag/2023-01-17)
- **reported** (2026, Android): the app shares `https://on.soundcloud.com/<code>`. [cobalt issue 1605](https://github.com/imputnet/cobalt/issues/1605)
- **measured**: `https://on.soundcloud.com/<18 chars>` answers 302 to `https://soundcloud.com/<user>/<slug>?si=<32 hex>&utm_source=<target>&utm_medium=text&utm_campaign=social_sharing`. Codes from 2023 have 5 characters and still work.
- **measured**: an old `soundcloud.app.goo.gl/<code>` link still answers 302 to its `soundcloud.com` link, although Firebase Dynamic Links shut down in 2025.
- **device**: the taps to the system sheet and the payload.

### Qobuz

- **reported** (2021, Android): Share lets the person choose an app, and the text is `<Listen to> <title> <by> <artist> <on> Qobuz https://open.qobuz.com/track/<id>` in the app's language. [Volumio forum](https://community.volumio.com/t/qobuz-connect-feature/12065?page=2)
- **reported** (Nov 2025): the same text in English. [qobine issue 165](https://github.com/SofusA/qobine/issues/165)
- **reported** (Mar 2023, seen only as a search excerpt): the share menu had a first step for Stories before "More". [Audiophile Style](https://audiophilestyle.com/forums/topic/46611-official-qobuz-issues-thread/page/200/)
- **measured**: `open.qobuz.com/track/<id>` answers 200 without a redirect. No tracking parameters in any example found.
- **device**: the current flow on both platforms.

## Shared links against `parseLink`

**measured**: each shape was run through `parseLink` (`src/lib/parse-url.ts`) at commit `01493d3`, bundled outside the repo. Short-link expansion (`src/lib/short-links.ts`) was read against the measured redirect chains, not run, and nothing was sent through the deployed Worker.

| What is shared | `parseLink` today |
|---|---|
| `open.spotify.com/track/<id>?si=…`, with `&context=…` or Branch parameters, with `<title> by <artist>` + newline before it | Track |
| `spotify.link/<code>`, `spotify.app.link/<code>?_p=…` | Short link. Both measured answers (the page with the track link, the 307 to `spotify.app.link`) fit the route |
| `link.tospotify.com/<code>` (Spotify's older short host, in a third-party parser only) | Refused: unknown site |
| `music.apple.com/<cc>/album/<slug>/<id>?i=<id>`, with `&l=<lang>`; `music.apple.com/<cc>/song/<slug>/<id>` | Track |
| `link.deezer.com/s/<code>`, with words before it | Short link. The measured chain (two 301s, the first to `link.deezer.com/?…` without a path) fits the route |
| `www.deezer.com/track/<id>?host=…&utm_…`, `www.deezer.com/en/track/<id>` | Track |
| `music.youtube.com/watch?v=<id>` with `&si=`, `&t=`, `&feature=share` | Track |
| `tidal.com/track/<id>/u`, `tidal.com/track/<id>?u`, `tidal.com/browse/track/<id>?u` | Track |
| `audiomack.com/<artist>/song/<slug>?share-user-id=<n>` | Track |
| `<artist>.bandcamp.com/track/<slug>` | Track |
| `i.y.qq.com/v8/playsong.html?…&songmid=<mid>…` (where a QQ Music share lands) | Track |
| **`c6.y.qq.com/base/fcgi-bin/u?__=<code>`** (what QQ Music shares) | **Refused: unknown site** |
| `i.y.qq.com/v8/playsong.html?…&songid=<number>` without `songmid` | Refused: not a song |
| `i2.y.qq.com/n3/other/pages/playsong/index.html?songid=<number>` | Refused: unknown site |
| A Bandcamp track on an artist's own domain | Refused: unknown site. Bandcamp now redirects these |
| `music.amazon.<tld>/albums/<ASIN>?trackAsin=…`, `music.amazon.<tld>/tracks/<ASIN>` | Refused by name: "Amazon Music links can't be converted yet." |
| `on.soundcloud.com/<code>`, `soundcloud.com/<user>/<slug>?si=…` | Refused by name: "SoundCloud links can't be converted yet." |
| `soundcloud.app.goo.gl/<code>` | Refused: unknown site |
| `open.qobuz.com/track/<id>`, `play.qobuz.com/track/<id>` | Refused by name: "Qobuz links can't be converted yet." |
| An album or playlist link from any source app | Refused: single songs only |

Notes for whoever closes the QQ Music gap:

- The code is in the query (`?__=<code>`), and the path is the same for every link. The existing short links keep the path and drop the query, so this one cannot be read the same way.
- The redirect needs GET: HEAD answers 500.
- The landing link is one `parseLink` already takes when it has a `songmid`.

`deezer.page.link` and `dzr.page.link` are still read as short links. Their links are dead, so they now end in "That short link doesn't lead to a song".

## What can keep boppin's entry out of the sheet

- **An own share screen with no route to the system sheet.** Open for QQ Music; unknown for TIDAL, Audiomack, Bandcamp and Amazon Music. Where the route exists it costs one more tap.
- **The item types (iOS).** An extension that declares only web URLs is hidden when the App hands over text, or a URL together with something else. Spotify has been reported both ways. Declaring text and web URL covers every payload reported here.
- **The MIME type (Android).** Every report is `text/plain`. An App that sent an image with the link in `EXTRA_TEXT` would not match a `text/plain` filter. No evidence any of these Apps does: **device**.
- **Ranking.** Both systems order the sheet themselves. On iOS the person can put the entry into Favorites. On Android an app can publish a Sharing Shortcut to appear in the Direct Share row.
- **Exclusion by the App.** Not possible on iOS. Possible on Android through `EXTRA_EXCLUDE_COMPONENTS`; no evidence of use.

## Device checklist

Build one debug receiver per platform that shows and logs exactly what arrived, then share one song from each App.

- iOS: a share extension with `TRUEPREDICATE` as its rule (debug builds only), logging each attachment's `registeredTypeIdentifiers` and the loaded value of every type.
- Android: an activity with `SEND` and `SEND_MULTIPLE` filters for `*/*`, logging action, type, `EXTRA_TEXT`, `EXTRA_SUBJECT`, `EXTRA_TITLE`, `EXTRA_STREAM` and `ClipData`.

For each of the 11 Apps on each platform, write down:

1. The taps from a playing song, and from a song in a list, to the system sheet, and the name of the button that opens it. For QQ Music, TIDAL, Audiomack, Bandcamp and Amazon Music: is there such a button at all?
2. Whether the receiver appears in the sheet, and where (apps row, behind More, Direct Share row).
3. iOS: the type identifiers, and whether there is one attachment or several. Android: action, MIME type, and which extras are set.
4. The exact string, to settle the words around the link and whether anything follows the link without a space. `parseLink` ends a link at white space, so a character glued to it would become part of it; QQ Music is the likeliest.
5. The link's host and shape. In particular:
   - Spotify: `open.spotify.com` or `spotify.link`, from Now Playing and from a song's menu
   - Apple Music: `/album/…?i=` or `/song/…`
   - Bandcamp: a track link or an album link for a song played from an album
   - Amazon Music: `/albums/…?trackAsin=` or `/tracks/…`
   - TIDAL: `/u` or `?u`
6. Then repeat item 2 with the production activation rule (text plus web URL, max count 1) and a `text/plain` filter: does the entry still appear for every App?
7. Share an album and a playlist once from Spotify and Apple Music: does the entry appear, and what arrives?
8. One share with the phone offline (YouTube Music is reported to take a different path).

## Questions this raised

- **QQ Music's short link**: without it, a share from QQ Music fails even where the system sheet is reachable. Does the Worker take `c6.y.qq.com` links?
- **Amazon Music, SoundCloud and Qobuz**: their shares will arrive at the entry and be refused. Two of them hand over the title and artist in the text, which a song search could use. What does the entry do with them?
- **Sharer tokens**: nearly every shared link identifies the person sharing (`si`, `host`, `share-user-id`, `hosteuin`). The Worker's canonical links drop them. The apps should not log or keep the raw payload.
- **Where the link is read**: the payload is free text, and the Worker's paste already takes the first link out of text. Whether the apps send the text as it came or read the link themselves belongs to the API decision.
