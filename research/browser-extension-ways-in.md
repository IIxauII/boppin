# What a browser extension of boppin's can do: send a music app's web page on to the Saved music app

Research for [Can a browser extension send a music app's web page on to the Saved music app, on a phone or a computer?](https://github.com/IIxauII/boppin/issues/368),
a ticket of [Map: a song link someone sent opens in their own music app](https://github.com/IIxauII/boppin/issues/359).
Read on 2026-12-12, against `main` at fb291aa: the iOS boppin app's lowest version is iOS 26.0
(`ios/Config/Base.xcconfig`), the Android boppin app's API 26, targeting API 37 (`android/app/build.gradle.kts`).
Nothing was built or run: no extension, no browser, no phone.

## The answer in short

- **iOS: yes on paper, in Safari only, after two steps by the person.** A Safari web extension ships inside the
  iOS boppin app. It runs on a music app's web page only after the person turned it on in Settings and allowed it
  on that site (or on every site). It can then ask the Worker for the song and send the tab on. Whether that
  navigation opens the Saved music app itself, and not that music app's web page in Safari, is the open point:
  Apple documents a universal link opening its app on a *tap*; WebKit's source lets a navigation with no tap
  through only when Safari loaded the page in a way that allows it. A phone has to show it.
  It does not run in a chat app's own web view. Apple's list of what `SFSafariViewController` shares with Safari
  doesn't name extensions.
- **Android: only for people whose browser is Firefox, in practice.** Chrome takes no extensions on phones (Chrome
  staff, October 2026). Firefox for Android takes any extension listed on addons.mozilla.org as Android
  compatible. Edge for Android takes only extensions Microsoft picked for its own list. Samsung Internet's
  extensions are a closed beta. In Firefox, a navigation an extension starts with no tap stays in the browser; a
  redirect may leave it, and Firefox asks first by default.
- **Desktop: yes, to the web player; to the desktop app only through the music app's own scheme, and the browser
  asks.** Chrome, Edge and Firefox take the same extension with small changes; Safari on macOS takes it packed in
  a Mac app. A bop's links are `https` links, so on a computer they open the music app's web page. Opening the
  installed desktop app means turning the link into that music app's scheme (`spotify:track:…`), which boppin
  doesn't hold today, and Chrome and Edge show a prompt before an outside app opens. Three stores, three reviews:
  Chrome Web Store (one-time fee, days to weeks), Edge Add-ons (free, up to seven business days), addons.mozilla.org
  (free, published at once, reviewed after). Safari goes through App Review.
- **The Saved music app**: an extension can keep its own (simplest, the same in every browser). It can use
  boppin.de's without reading it, by sending the tab through boppin.de, where the Worker reads its own cookie.
  Only in Safari can it read the boppin app's, through an app group and native messaging; the iOS boppin app has
  no app group today. On Android and on a computer there is no way to the boppin app's.
- **How often a music app's link opens in a browser on a phone**: no primary source gives a number.

## How to read the claims

- **Documented**: the vendor's own documentation, policy or support guide says it, linked.
- **Vendor staff**: a vendor's employee said it on the vendor's forum or tracker. First-hand, not documentation.
- **Source**: read in the engine's public source code, at the commit linked. The shipped browser may differ, and
  Safari's and Edge's own code around the engine is closed.
- **Inferred**: a conclusion drawn here from the above. It needs a device or browser to confirm.
- **Not documented**: looked for and not found.

## 1. What the extension would do

The same in every browser (inferred from the WebExtensions model the sections below cite):

1. It names the music apps' hosts in its manifest: the Catalog's `linkHosts` (`libs/catalog/src/catalog.ts`), such
   as `open.spotify.com`, `music.apple.com`, `www.deezer.com`, `music.youtube.com`, `tidal.com`.
2. On a song's page there, it asks the Worker for the bop (the link is a paste) and picks the Saved music app's
   real link.
3. It sends the tab to that link.

Two shapes do this:

- **A content script** on the music app's page reads the page's address, asks the extension's background script,
  which asks the Worker, and sets the page's location. The music app's web page shows until the answer comes.
- **A redirect rule** (`declarativeNetRequest`) sends the tab to a boppin.de address carrying the music app's link
  before the music app's page loads, and the Worker answers with a redirect to the Saved music app's link, as
  boppin.de's Auto-open does today for a short link (`website/src/saved-music-app.ts`, a 302). Nothing of the
  music app's page is read. It needs a new address on boppin.de.

Neither shows anything of boppin's when it works. Both need the Saved music app to differ from the music app the
page belongs to; otherwise there is nothing to do.

## 2. iOS: a Safari web extension inside the iOS boppin app

### How it ships

- **Documented.** "You implement a Safari web extension as a macOS, visionOS, or iOS app extension", distributed
  "with … an iOS app". It is available "in iOS 15 and later" ([Safari web extensions][swe]). It is built from the
  same manifest, JavaScript, HTML and CSS as an extension for other browsers.
- **Documented.** The extension has three parts: the app, the JavaScript in the browser, and "a native app
  extension that mediates between the macOS or iOS app and the JavaScript code" ([messaging][msg]).
- **Documented.** On iOS the background page must be non-persistent; with manifest version 3 it is a service
  worker or a non-persistent page ([optimizing][opt], [compatibility][compat]).
- **Documented.** App Review Guideline 4.4: apps containing extensions "should include some functionality, such
  as help screens and settings interfaces where possible" and "clearly and accurately disclose what extensions
  are made available in the app's marketing text". 4.4.2: "Safari extensions should not claim access to more
  websites than strictly necessary to function" ([App Review Guidelines][review]).
- **Inferred.** In the iOS boppin app this is one more extension target beside `Share/`, `ShareLink/` and
  `Open/`, built on GitHub's runners like the rest, and reviewed with the app.

### How a person turns it on, and what Safari asks

Two separate steps, both the person's:

1. **Turn the extension on.**
   - **Documented** (iPhone User Guide, iOS 26): in Settings, Apps, Safari, Extensions, pick the extension and
     turn on Allow Extension; with Safari profiles, once per profile. In Safari, the page menu's Manage Extensions
     turns an extension on or off as well ([Get extensions][guide]).
   - **Documented.** The boppin app can open that settings page: `SFSafariSettings.openExtensionsSettings(forIdentifiers:)`,
     iOS 26.2, only while the app is in front ([openExtensionsSettings][openext]). It can read whether the
     extension is on: `SFSafariExtensionManager.stateOfExtension(withIdentifier:)`, iOS 26.2 ([getStateOfExtension][extstate]).
     Both are above the boppin app's lowest version, iOS 26.0, so they need an `#available` check.
2. **Allow it on the music apps' sites.**
   - **Documented.** "Safari web extensions need permission from the user to access and update web pages." Naming
     hosts in the manifest (`host_permissions`, a content script's `matches`) only *requests* it. "When the user
     visits a page where they haven't granted access …, Safari shows a badge next to your extension's item that
     indicates the user needs to interact with the extension to grant it permission. … In iOS, the user selects
     the extension's entry in the More menu, and selects a permission option." On macOS the options are "a single
     use, for the day, or for all websites, or to deny". In Settings, each site can be set to "Ask, Allow, or
     Deny" ([permissions][perm]).
   - **Documented** (WWDC21 session 10104): injecting scripts is allowed only on websites where the extension has
     permission; when the extension's scripts need access the person hasn't given, Safari waits and shows a banner
     at the top of the screen, from which the person allows or rejects the sites ([Meet Safari Web Extensions on iOS][wwdc21]).
   - **Documented.** "Safari doesn't display requested host permissions in the install prompt" ([host_permissions on MDN][mdn-host]).
     From Safari 17, access given for a site holds in every profile and in private browsing ([permissions][perm]).
   - **Not documented**: whether the sites named in the manifest are listed in Settings to be allowed before the
     first visit, and the exact wording of the options on iOS 26.

   So the first song link after turning the extension on is not sent on: the music app's web page loads, Safari
   marks the extension, and the person has to allow it there, for that site or for all (inferred from the above).

### Running on the music apps' pages

- **Documented.** Content scripts, `tabs`, `scripting`, `storage`, `cookies` and `declarativeNetRequest` are
  supported; `tabs` needs host permission. Not on iOS: `webRequest`, `contextMenus`/`menus`, creating windows.
  Blocking `webRequest` is not supported in Safari at all ([compatibility][compat]).
- **Documented.** A redirect rule needs the `declarativeNetRequestWithHostAccess` permission, and "Safari also
  requires user permission to perform redirect rules for both the originating and destination sites"
  ([blocking content][dnr]). For the redirect shape that is each music app's site and boppin.de.
- **Inferred.** The background script may call the Worker. The Worker's endpoints for the boppin apps
  (`/api/v1/bops`) would get a third caller; whether that needs a change is the spec's question, not this file's.

### Sending the tab on to the Saved music app

The Saved music app's real link is an `https` link that the music app claims as a universal link (Spotify:
"It opens the Spotify app if it's installed, and otherwise opens in the Spotify web player", [Spotify URIs and IDs][spotify-uri]).

- **Documented.** "With universal links, users open your app when they click links to your website within their
  browser app". "If the user taps a universal link in a different domain, the system opens the link in your app"
  ([Allowing apps and websites to link to your content][ul]). An address typed into the browser "will never open
  the app, as this is direct navigation within the web browser". "Redirection is allowed, although not preferred,
  when opening universal links from another app. If the link tapped on by the user is not a universal link but
  redirects to one, the user will be routed through the web browser to the app" ([TN3155][tn3155]).
- **Documented.** The person can have chosen the browser for a domain (long-press a link, open in Safari); that
  choice then holds for the domain's universal links ([TN3155][tn3155]).
- **Not documented**: what Safari does when a script, with no tap, moves the tab to another app's universal link.
- **Source** (WebKit, the engine; Safari's own code is closed). WebKit hands a navigation to the app that claims
  the link only when all of these hold ([WebPageProxy.cpp][wk-wpp], `decidePolicyForNavigationAction`;
  [APINavigationAction.h][wk-nav], `shouldOpenAppLinks`; [NavigationState.mm][wk-ns], `tryInterceptNavigation`):
  it is in the main frame, the host differs from the page's, it is not back or forward, and the navigation's
  policy is `ShouldAllow`. A navigation gets `ShouldAllow` while a user gesture is being handled; with no gesture
  a main-frame script passes on the policy its own page was loaded with ([FrameLoader.cpp][wk-fl],
  `shouldOpenExternalURLsPolicyToApply`; [DocumentLoader.cpp][wk-dl], `shouldOpenExternalURLsPolicyToPropagate`).
  A load the embedding app starts without saying otherwise gets `ShouldAllowExternalSchemesButNotAppLinks`
  ([WebPageProxy.cpp][wk-wpp], `loadRequest`).
- **Inferred.** Three cases follow:
  - The person taps something the extension put on the page (a line saying where the song opens): a tap on a link
    to another domain, the documented case. It shows something of boppin's.
  - The content script sets the location with no tap: the Saved music app opens only if Safari loaded the music
    app's page with `ShouldAllow`. TN3155's sentence on redirects suggests Safari does so for a link that came
    from another app, and not for a typed address. That is the map's case (a link tapped in a chat), so it may
    work there and not for a link opened from a bookmark or typed.
  - A redirect rule, or a redirect through boppin.de: the same policy decides, as for any redirect of that load.
- **Source.** `browser.tabs.update({ url })` from the background script loads the address through the browser's
  own delegate, or by a plain `loadRequest:` ([WebExtensionTabCocoa.mm][wk-tab], `WebExtensionTab::loadURL`), the
  kind of load WebKit starts without app links. **Inferred**: it would load the Saved music app's web page in
  Safari, not open the app.
- **A scheme** (`spotify:…`): WebKit allows other apps' schemes under both policies ([APINavigationAction.h][wk-nav],
  `shouldOpenExternalSchemes`). **Not documented**: Safari's question before it opens another app from a page.
  boppin holds no schemes: a bop's links are `https` links on the Catalog's hosts.
- When the Saved music app isn't installed either, its link opens as a web page in Safari (documented,
  [universal links][ul]).

### Where it runs, and where it doesn't

- **Documented.** Safari, and Mac web apps ([Safari web extensions][swe]).
- **`SFSafariViewController`** (a chat app showing a page in Safari's sheet). **Documented**: "The web interface
  supports Safari features such as Reader, AutoFill, Fraudulent Website Warning, and content blocking"
  ([SFSafariViewController][sfvc]). Extensions aren't in the list. **Not documented** either way; **inferred**:
  they don't run there. The sheet's button to open the page in Safari would bring the person to where the
  extension runs.
- **A chat app's own web view** (`WKWebView`). **Documented**: an app can load web extensions into its own web
  views with `WKWebExtension` and its controller, iOS 18.4 ([WKWebExtension][wkext]); that is the host app's
  choice and its own extensions. **Inferred**: a Safari web extension of boppin's never runs in another app's web
  view.
- **Other browsers on iOS.** **Documented**: "It is up to third-party web browsers to enable universal links
  functionality" ([TN3155][tn3155]). **Not documented**: any other iOS browser running an extension that ships
  inside the boppin app. Treat the iOS extension as Safari's alone.
- Which chat apps hand a link to Safari and which keep it in their own browser was collected for boppin's own
  links in `docs/research/link-opening.md` on the `research/link-opening` branch (reported there, not re-checked
  here).

## 3. Android

The Android version (API 26 to 37) decides nothing here: which browser the person uses, and that browser's
version, do (inferred; the lowest Android each browser installs on was not read).

| Browser | Takes extensions? | How boppin's would get in | Kind |
| --- | --- | --- | --- |
| Chrome | No. "There are still no plans to add extension support to mobile" (Chrome Extensions DevRel, 8 October 2026, [chromium-extensions group][cr-group]). Chromium's work on extensions for "Desktop builds of Chrome on Android" says "Any work related to mobile platforms is explicitly out-of-scope" ([Chromium issue 356905053][cr-issue]). | It can't. | Vendor staff |
| Firefox | Yes. "Starting December 14, 2023, extensions marked as Android compatible" on addons.mozilla.org are openly available ([Mozilla Add-ons blog][moz-open]). | Listed on addons.mozilla.org with a `gecko_android` entry in the manifest ([Extension Workshop][moz-android]). | Documented |
| Edge | Only the ones Microsoft put on its mobile list. A developer asks through Microsoft's request form "to express interest in having an extension considered for inclusion in the mobile extensions experience"; it "does not guarantee that an extension will be added", and "selection is subject to Microsoft's evaluation criteria and mobile platform requirements" (Microsoft collaborator, August 2026, [MicrosoftEdge-Extensions issue 732][edge-732]). Microsoft's API table marks which APIs work on Android ([Supported APIs][edge-api]). | Published on Edge Add-ons, then picked by Microsoft. | Vendor staff, documented |
| Samsung Internet | "The Samsung Internet Extensions project is in a closed beta phase. Only permitted developers can develop extensions", distributed through the Galaxy Store ([extension guide][samsung]). Which APIs it has is not documented. | Not open to boppin. | Documented |

Other Android browsers were not read. A chat app's own `WebView` runs no extension (inferred: an extension belongs
to a browser).

### Firefox for Android, the one open way

- **Turning it on.** **Documented**: installed from addons.mozilla.org; "on Firefox for Android permissions are
  granted automatically and the user isn't given the option to deny them" ([differences][moz-diff]). From Firefox
  127 the hosts in `host_permissions` and `content_scripts` are shown in the install prompt ([host_permissions on MDN][mdn-host]).
  "Users can't edit an extension's host permission grants in Add-ons Manager on Firefox for Android", and Firefox
  for Android doesn't show when a host permission request is pending; Mozilla recommends Manifest V2 there
  ([Extension Workshop][moz-android]).
- **Running on the pages.** **Documented**: "The tabs API enables you to perform most of the actions you can on
  the desktop"; background service workers aren't supported (an event page is); `runtime.connectNative()` and
  `runtime.sendNativeMessage()` "are not available"; "data in sync storage is not synchronized"
  ([differences][moz-diff], [Extension Workshop][moz-android]).
- **Sending the tab on.** **Source** (Firefox for Android, [AppLinksInterceptor.kt][fx-ali], `onLoadRequest`): an
  `https` link goes to the app that claims it only when the navigation is "intentional" (a user gesture, a
  redirect in the main frame, or a direct navigation), the domain differs from the page's, and the person's
  "Open links in apps" setting allows it. That setting's default is to ask first ([Settings.kt][fx-settings],
  `openLinksInExternalApp`). **Inferred**: a content script that sets the location with no tap keeps the person
  in Firefox, on the Saved music app's web page. A redirect may reach the app, after Firefox's question. A tap
  on something the extension shows counts as a gesture.
- **Custom Tabs.** **Source**: Firefox wires extensions to custom tabs as to its own tabs
  ([WebExtensionSupport.kt][fx-wes], over `allTabs`, which is "normal, private and CustomTabs"). **Inferred**:
  when Firefox is the default browser and a chat app opens the link in a Custom Tab, the extension runs there too.

### Edge for Android

- **Documented**: `tabs`, `scripting`, `storage`, `cookies`, `declarativeNetRequest`, `webNavigation` and
  `runtime` are marked for Android ([Supported APIs][edge-api]).
- **Documented** for Chrome on Android, the engine Edge shares: "Chrome won't launch an external application"
  when "a JavaScript timer tried to open an application without a user gesture", nor for an intent address that
  "is initiated without user gesture" ([Android Intents with Chrome][cr-intents]). **Not documented**: the same
  for Edge, and for an `https` App Link an extension navigates to.

## 4. Desktop: Chrome, Edge, Firefox, Safari on macOS

### The desktop app, or only the web player?

- **Documented.** A bop's real link is an `https` link. For Spotify it "opens the Spotify app if it's installed,
  and otherwise opens in the Spotify web player"; the other form is the Spotify URI, `spotify:track:…`
  ([Spotify URIs and IDs][spotify-uri]). The other music apps' desktop links were not read.
- **Inferred.** In Chrome, Edge and Firefox an `https` link an extension navigates to stays a web page: the web
  player, or the music app's page for the song. That is already "the Saved music app" for a music app with no
  desktop app.
- **Safari on macOS.** **Documented**: universal links exist on macOS ([universal links][ul]). **Source**: WebKit's app-link path is
  compiled for macOS as for iOS ([PlatformHave.h][wk-have], `HAVE_APP_LINKS`), under the rules of section 2.
  **Inferred**: in Safari a music app's `https` link can open its Mac app, if that app claims the domain and the
  navigation passes WebKit's policy. For the other browsers on a Mac: "Universal links may not be enabled in
  every web browser" (documented, [TN3155][tn3155]).
- **The music app's scheme** is the way to the desktop app from Chrome, Edge and Firefox.
  - **Documented** (Chrome's policy definitions, which Edge shares): by default "no protocols can launch without a
    prompt"; the person "can select 'Always allow' to skip all future confirmation prompts for the protocol on
    this site" ([AutoLaunchProtocolsFromOrigins][cr-pol-auto], [ExternalProtocolDialogShowAlwaysOpenCheckbox][cr-pol-box]).
  - **Vendor staff** (Firefox): a page that opens a scheme gets a question first, whether to allow it to open the
    link. When an extension's own page opens the scheme, that question "is skipped" and the app, or the app
    chooser, comes at once: Mozilla QA reproduced this in December 2021, and the bug is still open
    ([Bugzilla 1744960][bz-1744960]). What a content script on a music app's page gets was not in the bug.
  - **Not documented**: Safari's question on macOS.
  - **Inferred.** boppin would need a scheme for each music app's real link, which the Catalog doesn't hold.

### How each store publishes and reviews

| | Account and cost | Review | What it asks of this extension |
| --- | --- | --- | --- |
| Chrome Web Store | A developer account with "a one-time registration fee" ([register][cws-reg]; the amount is not in the documentation read). | "A combination of manual and automated systems." "For most extensions, review is completed within a few days, but it can take up to a few weeks"; longer with "broad host permissions" and for new developers and new extensions ([review process][cws-review]). | "An extension must have a single purpose that is narrow and easy to understand." "Request access to the narrowest permissions necessary." "Collection and use of web browsing activity is prohibited, except to the extent required for a user-facing feature", with a privacy policy and a prominent disclosure ([program policies][cws-pol]). |
| Edge Add-ons | "There is no registration fee." A Partner Center account owned by a Microsoft account; an individual account is checked faster than a company's ([register][edge-reg]). | "The certification process can take up to seven business days." ([publish][edge-pub]) | A single-purpose description, a justification for each permission, a data-usage statement and a privacy policy address ([publish][edge-pub]). The package is the Chrome one. Being on Edge Add-ons does not put it on Edge for Android (section 3). |
| addons.mozilla.org | A Mozilla account; the documentation names no fee ([submitting][amo-submit]). | The validator runs, then "Your add-on is published and available on AMO", and "may be subject to further review" later. Code that is hard to read, such as minified code, needs a source package ([submitting][amo-submit]). | "The transmission of browsing activity is only permitted as part of the add-on's primary function." Personal data, which includes "browsing activity data", needs consent before it is sent ([add-on policies][amo-pol]). New extensions "must adopt the Firefox built-in data collection consent system": the manifest's `data_collection_permissions`, where `browsingActivity` covers "specific URLs" ([built-in data consent][amo-consent]). The page's address going to the Worker is that. |
| Safari (macOS and iOS) | The Apple Developer Program, which the iOS boppin app already needs ([distributing][dist]). | App Review, as an app: the iOS extension inside the iOS boppin app; the macOS one inside a Mac app. | Guidelines 4.4 and 4.4.2 above ([App Review Guidelines][review]). The Mac app can be made from the extension's files in App Store Connect "without requiring a Mac or access to Xcode" ([packager][packager]). Updates come only through the App Store ([compatibility][compat]). |

- **Documented.** Chrome shows the hosts an extension asks for when it is installed; Firefox does from version 127;
  Safari doesn't and asks per site, as on iOS ([host_permissions on MDN][mdn-host], [permissions][perm]).
- **Inferred.** One codebase serves all four with a manifest per browser. Firefox for Android and Safari on iOS
  rule out a background service worker as the only background (documented above), so the background is an event
  page there.

## 5. Where the extension gets the Saved music app from

Today (`main` at fb291aa): boppin.de keeps it in the cookie `saved-music-app`, set `HttpOnly; Secure; SameSite=Lax`
for a year (`website/src/saved-music-app.ts`). The iOS boppin app keeps it in `UserDefaults.standard`
(`ios/BoppinKit/Sources/BoppinKit/SavedMusicApp.swift`), the Android boppin app in private `SharedPreferences`
(`android/app/src/main/kotlin/de/boppin/SavedMusicApp.kt`). The glossary says neither a browser nor a boppin app
sees the other's.

| From | How | Where it works | Kind |
| --- | --- | --- | --- |
| **The extension's own setting** | `storage.local`, picked on the extension's own options page or popup. | Every browser above. It is a third Saved music app beside the browser's and the boppin app's. `storage.sync` does not sync in Safari ("syncing not supported", [compatibility][compat]) nor from Firefox for Android ([differences][moz-diff]). | Documented API, inferred use |
| **boppin.de's, unread** | The redirect shape: the tab goes through a boppin.de address and the Worker reads its own cookie, as for a short link. A `SameSite=Lax` cookie goes along on a top-level navigation. | Every browser; it is that browser's Saved music app, by the glossary's rule. Needs a new address on boppin.de, and in Safari the person's permission for boppin.de too ([blocking content][dnr]). | Inferred |
| **boppin.de's, read** | The `cookies` API with the `cookies` permission and host permission for boppin.de ([chrome.cookies][cr-cookies]; in Safari the API is supported except `onChanged`, [compatibility][compat]; marked for Edge on Android, [Supported APIs][edge-api]). A page script can't read an `HttpOnly` cookie. The API's `Cookie` has an `httpOnly` field, "True if the cookie is marked as HttpOnly (i.e. the cookie is inaccessible to client-side scripts)", so the API hands such cookies over (inferred: the page doesn't say so in as many words). | Chrome and Edge on paper; Safari and Firefox for Android not confirmed. | Inferred from Chrome's documentation, else not documented |
| **boppin.de tells the extension** | boppin.de's Settings page sends the pick to the extension: `externally_connectable` with boppin.de in `matches`, and `browser.runtime.sendMessage` from the page (Safari 15.4 and later; [web page messaging][webmsg], [compatibility][compat]). Or a content script on boppin.de's Settings page. | Safari documented; the others not read. | Documented for Safari |
| **The boppin app's, on the same iPhone** | An app group shared by the boppin app and the extension's native part, and the Saved music app kept in the group's defaults. The background script asks with `browser.runtime.sendNativeMessage` (the `nativeMessaging` permission); "Content scripts … cannot send messages to the native app extension", and "You can't send messages from a containing iOS app to your web extension's JavaScript scripts", so the extension asks each time ([messaging][msg], [App Groups Entitlement][appgroups]). | Safari on iOS only. The iOS boppin app has no app group today (`ios/App/Boppin.entitlements` holds only `applinks:boppin.de`), so the Saved music app would move to, or be copied into, the group. | Documented mechanism, inferred change |
| **The boppin app's, on Android** | None. Firefox for Android has no native messaging ([differences][moz-diff]). Chrome's native messaging names host locations for Windows, macOS and Linux only ([native messaging][cr-native]). | Nowhere. | Documented |
| **A program on the computer** | Native messaging needs a host program installed and registered on the computer ([native messaging][cr-native]). boppin has none. | Nowhere today. | Documented |

Reading the boppin app's Saved music app from Safari would be the first time a browser sees the boppin app's
choice. The glossary's sentence "neither one sees the other's" would change with it.

## 6. How often a music app's link opens in a browser on a phone

- **Not documented.** No vendor or measurement source read here gives a share of music app links that open in a
  phone's browser. Two web searches found only marketing pages that name no method.
- **Documented**, and all there is: such a link opens the music app when it is installed and the browser
  otherwise ([Spotify URIs and IDs][spotify-uri], [universal links][ul]); a typed address, and a link in a browser on the same
  domain, stay in the browser ([TN3155][tn3155]).
- **Inferred.** The extension's case is the person who lacks the sender's music app and whose link lands in a
  browser that takes extensions: Safari on iOS; Firefox, or a Custom Tab of Firefox's, on Android. A link a chat
  app keeps in its own web view never reaches it.

## 7. How this sits beside the other ways in

- The share sheet action of [#361](https://github.com/IIxauII/boppin/issues/361) and the share sheet entry of
  [#362](https://github.com/IIxauII/boppin/issues/362) get the link with a tap each time and nothing to set up
  beyond the boppin app. The extension is the reverse: setting up twice on iOS (turn on, allow the sites), then
  nothing per link, if the open point of section 2 holds.
- #361 left open whether a link opened for the person lands in its music app or in Safari. The same question
  decides the extension on iOS, and one test on a phone can answer both.
- On Android the share sheet entry of #362 reaches everyone with the boppin app; the extension reaches only
  Firefox's users.

## 8. What only a real device or browser can confirm

iOS, Safari:

1. A content script on a music app's page, reached by tapping the link in a chat app, sets the location to the
   Saved music app's link with no tap: does the Saved music app open, or its web page in Safari? The same from a
   Reading List entry, a bookmark and a typed address.
2. The same through a `declarativeNetRequest` redirect to a boppin.de address that answers with a 302.
3. `browser.tabs.update` with the Saved music app's link: the app, or its page?
4. A scheme (`spotify:…`) set by the content script: what Safari asks, and whether it asks each time.
5. Whether the extension runs in `SFSafariViewController` (a chat app that shows links in Safari's sheet).
6. What the person sees on the first music app page after turning the extension on: the badge, the banner, the
   options' wording on iOS 26, and whether Settings lists the manifest's sites to allow beforehand.
7. How long the music app's page shows before the content script's navigation, on a phone's network.
8. Whether the native part reads the app group's value while the boppin app isn't running, and how long
   `sendNativeMessage` takes.
9. Whether Safari's `cookies` API returns boppin.de's `HttpOnly` cookie.

Android:

10. Firefox: a content script's navigation with no tap, a redirect rule, and a redirect through boppin.de, each to
    a link the Saved music app claims; what Firefox asks with "Open links in apps" at its default.
11. Firefox: whether the extension runs in a Custom Tab a chat app opens, and what the install prompt shows.
12. Edge: whether Microsoft would list the extension at all, and the same navigations as in 10.

Desktop:

13. Chrome, Edge, Firefox: the prompt for the music app's scheme when a content script sets it and when the
    background script does, and whether "always allow" is offered for an extension.
14. Safari on macOS: whether a music app's `https` link opens its Mac app from an extension's navigation.
15. Each store's actual review time and questions for an extension that reads the address of music apps' pages
    and sends the tab elsewhere.

[swe]: https://developer.apple.com/documentation/safariservices/safari-web-extensions
[perm]: https://developer.apple.com/documentation/safariservices/managing-safari-web-extension-permissions
[msg]: https://developer.apple.com/documentation/safariservices/messaging-between-the-app-and-javascript-in-a-safari-web-extension
[webmsg]: https://developer.apple.com/documentation/safariservices/messaging-between-a-webpage-and-your-safari-web-extension
[compat]: https://developer.apple.com/documentation/safariservices/assessing-your-safari-web-extension-s-browser-compatibility
[dnr]: https://developer.apple.com/documentation/safariservices/blocking-content-with-your-safari-web-extension
[opt]: https://developer.apple.com/documentation/safariservices/optimizing-your-web-extension-for-safari
[dist]: https://developer.apple.com/documentation/safariservices/distributing-your-safari-web-extension
[packager]: https://developer.apple.com/documentation/safariservices/packaging-and-distributing-safari-web-extensions-with-app-store-connect
[openext]: https://developer.apple.com/documentation/safariservices/sfsafarisettings/openextensionssettings(foridentifiers:completionhandler:)
[extstate]: https://developer.apple.com/documentation/safariservices/sfsafariextensionmanager/getstateofextension(withidentifier:completionhandler:)
[sfvc]: https://developer.apple.com/documentation/safariservices/sfsafariviewcontroller
[wkext]: https://developer.apple.com/documentation/webkit/wkwebextension
[ul]: https://developer.apple.com/documentation/xcode/allowing-apps-and-websites-to-link-to-your-content
[tn3155]: https://developer.apple.com/documentation/technotes/tn3155-debugging-universal-links
[appgroups]: https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.security.application-groups
[guide]: https://support.apple.com/guide/iphone/get-extensions-iphab0432bf6/26/ios/26
[wwdc21]: https://developer.apple.com/videos/play/wwdc2021/10104/
[review]: https://developer.apple.com/app-store/review/guidelines/
[wk-wpp]: https://github.com/WebKit/WebKit/blob/4e0b0502fe535da182704f07b56750f26c915e83/Source/WebKit/UIProcess/WebPageProxy.cpp
[wk-nav]: https://github.com/WebKit/WebKit/blob/4e0b0502fe535da182704f07b56750f26c915e83/Source/WebKit/UIProcess/API/APINavigationAction.h
[wk-ns]: https://github.com/WebKit/WebKit/blob/4e0b0502fe535da182704f07b56750f26c915e83/Source/WebKit/UIProcess/Cocoa/NavigationState.mm
[wk-fl]: https://github.com/WebKit/WebKit/blob/4e0b0502fe535da182704f07b56750f26c915e83/Source/WebCore/loader/FrameLoader.cpp
[wk-dl]: https://github.com/WebKit/WebKit/blob/4e0b0502fe535da182704f07b56750f26c915e83/Source/WebCore/loader/DocumentLoader.cpp
[wk-tab]: https://github.com/WebKit/WebKit/blob/4e0b0502fe535da182704f07b56750f26c915e83/Source/WebKit/UIProcess/Extensions/Cocoa/WebExtensionTabCocoa.mm
[wk-have]: https://github.com/WebKit/WebKit/blob/4e0b0502fe535da182704f07b56750f26c915e83/Source/WTF/wtf/PlatformHave.h
[mdn-host]: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/host_permissions
[spotify-uri]: https://developer.spotify.com/documentation/web-api/concepts/spotify-uris-ids
[cr-group]: https://groups.google.com/a/chromium.org/g/chromium-extensions/c/tCUm3kceybk
[cr-issue]: https://issues.chromium.org/issues/356905053
[cr-intents]: https://developer.chrome.com/docs/android/intents
[cr-cookies]: https://developer.chrome.com/docs/extensions/reference/api/cookies
[cr-native]: https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging
[cr-pol-auto]: https://github.com/chromium/chromium/blob/e50202f900ad84699f2490966ac3f7763ff13ee0/components/policy/resources/templates/policy_definitions/Miscellaneous/AutoLaunchProtocolsFromOrigins.yaml
[cr-pol-box]: https://github.com/chromium/chromium/blob/e50202f900ad84699f2490966ac3f7763ff13ee0/components/policy/resources/templates/policy_definitions/Miscellaneous/ExternalProtocolDialogShowAlwaysOpenCheckbox.yaml
[cws-reg]: https://developer.chrome.com/docs/webstore/register
[cws-review]: https://developer.chrome.com/docs/webstore/review-process
[cws-pol]: https://developer.chrome.com/docs/webstore/program-policies/policies
[moz-open]: https://blog.mozilla.org/addons/2023/11/28/open-extensions-on-firefox-for-android-debut-december-14-but-you-can-get-a-sneak-peek-today/
[moz-android]: https://extensionworkshop.com/documentation/develop/developing-extensions-for-firefox-for-android/
[moz-diff]: https://extensionworkshop.com/documentation/develop/differences-between-desktop-and-android-extensions/
[amo-submit]: https://extensionworkshop.com/documentation/publish/submitting-an-add-on/
[amo-pol]: https://extensionworkshop.com/documentation/publish/add-on-policies/
[amo-consent]: https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/
[fx-ali]: https://github.com/mozilla-firefox/firefox/blob/a032356c115b51a4e98c62fa6dbb313abd4700f5/mobile/android/android-components/components/feature/app-links/src/main/java/mozilla/components/feature/app/links/AppLinksInterceptor.kt
[fx-settings]: https://github.com/mozilla-firefox/firefox/blob/a032356c115b51a4e98c62fa6dbb313abd4700f5/mobile/android/fenix/app/src/main/java/org/mozilla/fenix/utils/Settings.kt
[fx-wes]: https://github.com/mozilla-firefox/firefox/blob/a032356c115b51a4e98c62fa6dbb313abd4700f5/mobile/android/android-components/components/support/webextensions/src/main/java/mozilla/components/support/webextensions/WebExtensionSupport.kt
[bz-1744960]: https://bugzilla.mozilla.org/show_bug.cgi?id=1744960
[edge-732]: https://github.com/microsoft/MicrosoftEdge-Extensions/issues/732
[edge-api]: https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/api-support
[edge-reg]: https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/create-dev-account
[edge-pub]: https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension
[samsung]: https://developer.samsung.com/internet/android/extension-guide.html
