# Whether the iOS boppin app can catch a music app's link when it is opened on the iPhone

Research for [Can the iOS boppin app catch a music app's link when it is opened on the iPhone?](https://github.com/IIxauII/boppin/issues/369),
a ticket of [Map: a song link someone sent opens in their own music app](https://github.com/IIxauII/boppin/issues/359).
Read on 2026-12-12, against the iOS boppin app's lowest version, iOS 26.0 (`ios/Config/Base.xcconfig`).
Nothing was built or run: no Xcode, no simulator, no phone. Two public association files were read from Apple's
CDN, marked **Measured** below.

## The answer in short

- **No. Nothing of boppin's stands between a tap on a music app's link and where iOS sends it.** With that music
  app installed, iOS hands the link straight to it, "without routing through the person's default web browser or
  your website". Without it, the link opens in the default browser.
- **Universal links**: which app opens `open.spotify.com` is decided by a file on `open.spotify.com` that only
  Spotify can put there, and it lists Spotify's own apps. The boppin app can claim links on `boppin.de` (the
  Claimed link) and nowhere else. `music.apple.com` has no such file at all: iOS sends it to Apple Music by a rule
  of its own.
- **The music apps' own schemes** (`spotify:`): iOS lets a second app declare one, and Apple documents the result
  as undefined, with no way for the person to choose. A link someone was sent is an `https` link, not a
  `spotify:` one, so the scheme would catch little even when it went boppin's way. The App Review Guidelines
  name no rule about schemes, but several of their rules fit this case (inferred).
- **Settings**: iOS has no setting that gives a kind of link to an app, beyond the Default Apps list (browser,
  email, messaging, calling, navigation in the EU and Japan, and others that are no links). Music is not on it,
  and the iOS 27 guide says so in words. The one per-link choice a person has is between the app that claims a
  domain and the browser.
- **Being the default browser** is the only setting that would put an app in a music app's link's way, and only
  when that music app isn't installed. Apple asks such an app to be a real browser that goes "directly to the
  specified destination", rules out one that "redirect[s] to unexpected locations", and ignores its own universal
  links: the boppin app would lose Claimed links.
- **Other routes**: a content blocker can block and hide but not redirect; no Shortcuts automation fires when a
  link is opened; Messages builds a link's preview from the linked site alone; a network extension sees
  connections, and a universal link opens with none. A Safari web extension acts only on a link that reaches
  Safari ([#368](https://github.com/IIxauII/boppin/issues/368)). What is left is what the person starts
  themselves: the share sheet or a shortcut ([#361](https://github.com/IIxauII/boppin/issues/361)).

## How to read the claims

- **Documented**: Apple's developer documentation, a technote, a WWDC session, the App Review Guidelines or
  Apple's support pages say it, linked.
- **Apple staff**: an Apple engineer (DTS) said it on Apple's developer forums. First-hand, but not documentation.
- **Measured**: read on 2026-12-12 from a public address, named.
- **Reported**: a developer said it on Apple's forums, and Apple's documentation doesn't. A lead only.
- **Inferred**: a conclusion drawn here from the above. It needs a phone, or a submission, to confirm.
- **Not documented**: looked for in the sources above and not found.

## 1. Universal links: can the boppin app be opened by another company's web links?

- **Documented.** "When users tap or click a universal link, the system redirects the link directly to your app
  without routing through the person's default web browser or your website." "If the person hasn't installed your
  app, the system opens the URL in their default web browser"
  ([Allowing apps and websites to link to your content][allow]).
- **Documented.** What decides it is a two-way association. The app names the domain in its Associated Domains
  entitlement, and the domain serves a file naming the app: "The apps in the `apple-app-site-association` file on
  your website must have a matching Associated Domains Entitlement." The file sits at
  `https://<fully qualified domain>/.well-known/apple-app-site-association`, "using `https://` with a valid
  certificate and with no redirects", and each subdomain serves its own ([Supporting associated domains][assoc]).
- **Documented.** "When someone installs your app, the system checks a file stored on your web server to verify
  that your website allows your app to open URLs on its behalf. Only you can store this file on your server,
  securing the association of your website and your app" ([Allowing apps and websites to link][allow]).
- **Documented.** "This two-way secure handshake ensures nobody can redirect your users into their apps instead of
  yours" ([What's new in Universal Links, WWDC 2019][wwdc19]).
- **Documented.** Since iOS 14 the device asks Apple's CDN for the file, not the site; the CDN fetches it from the
  site ([Supporting associated domains][assoc], [TN3155][tn3155]). The entitlement's other modes change only who
  may fetch the file directly: `developer` for devices in developer mode and apps signed for development,
  `managed` for devices under a mobile device management profile ([Associated Domains Entitlement][adent]).
- **Measured.** Apple's CDN holds `open.spotify.com`'s file
  (`https://app-site-association.cdn-apple.com/a/v1/open.spotify.com`). Its `applinks` name five app IDs, all
  `com.spotify.client…` under three team prefixes, each with `/track/*` among its paths.
- **Measured.** `music.apple.com` serves no association file: Apple's CDN answers 404 for it
  (`Apple-Failure-Reason: SWCERR00401 Bad JSON content`), and the address itself answers an HTML page.
- **Documented.** "The system directs well-known types of URLs to the corresponding system apps, and well-known
  `http`–based URLs to specific apps such as Maps, YouTube, and Music"
  ([Defining a custom URL scheme for your app][scheme]).

**Inferred.**

- The boppin app can't be opened by a link on `open.spotify.com`, or on any other music app's host: the music app's
  company would have to list the boppin app's ID in its own file. Writing the host into the boppin app's
  entitlement does nothing without that.
- No file decides `music.apple.com`: iOS itself sends it to Apple Music, so there is nothing for anyone else to be
  listed in.
- The `developer` and `managed` modes are no way round: both still read the file from the music app's own host.
- The only universal links the boppin app can have are on a host boppin controls. That is the Claimed link on
  `boppin.de`, which it has today.

## 2. The music apps' own schemes, such as `spotify:`

- **Documented.** A second app can declare a scheme another app uses: the identifier beside a scheme "doesn't
  prevent other apps from registering the same scheme and handling the associated links". "If multiple apps
  register the same scheme, the app the system targets is undefined. There's no mechanism to change the app or to
  change the order apps appear in a Share sheet" ([Defining a custom URL scheme for your app][scheme]).
  "The device can have more than one app registered to handle a scheme" ([canOpenURL(_:)][canopen]).
- **Apple staff.** "Another developer's app can claim to handle that URL scheme, at which point it's indeterminate
  as to which app will be opened" ([forum thread 71540][f71540], DTS engineer, January 2017).
- **Documented.** Apple's own advice runs the other way: "While custom URL schemes are an acceptable form of deep
  linking, universal links are strongly recommended" ([scheme][scheme]). "Custom URL schemes are inherently
  insecure and can be abused by malicious developers. New uses of custom URL schemes are highly discouraged"
  ([WWDC 2019][wwdc19]).
- **Documented.** Some schemes are the system's: "Some URL schemes are reserved for system use"
  ([scheme][scheme]). A music app's scheme is not among the ones Apple names (`mailto`, `tel`, `sms`, `facetime`).
- **Not documented: an App Review rule about schemes.** The [App Review Guidelines][guidelines] (last updated
  October 16, 2026) don't mention URL schemes. The rules that fit:
  - 2.5.9: apps that alter "native user interface elements or behaviors will be rejected. For example, apps should
    not block links out to other apps or other features that users would expect to work a certain way."
  - 4.1(b): "Submitting apps which impersonate other apps or services is considered a violation of the Developer
    Code of Conduct and may result in removal from the Apple Developer Program."
  - 5.2.1: "Don't use protected third-party material such as trademarks … in your app without permission, and
    don't include misleading, false, or copycat representations, names, or metadata in your app bundle".
  - 2.5.1: "Apps should use APIs and frameworks for their intended purposes".
- **Reported.** A forum post says Apple no longer lets several apps register one scheme, citing a 2016 answer
  elsewhere ([thread 701444][f701444], no Apple reply). Apple's current page, quoted above, says the opposite.

**Inferred.**

- **The scheme isn't what was sent.** A song link in a chat is an `https` link (`https://open.spotify.com/track/…`).
  iOS routes it as section 1 says, and no scheme is asked. A `spotify:` link is opened by another app, or by the
  music app's own web page once the `https` link has landed in a browser.
- **With the music app installed**, a second claim on its scheme makes every opening of that scheme undefined, and
  the person can't put it right. When iOS picks the boppin app, the music app's own links are broken for that
  person. Guideline 2.5.9's example describes that.
- **With the music app not installed**, the boppin app would be the only app holding the scheme, so the result is
  defined: a page or app that opens `spotify:…` would open the boppin app. Whether a music app's web page opens
  its scheme on a phone without the app, and what Safari asks before it follows one, is not in Apple's
  documentation. The claim turns undefined the day the person installs that music app.
- **App Review.** Declaring another company's scheme in order to take its links is a use the guidelines' wording
  on impersonation, third-party names in the bundle and expected link behaviour all describe. Whether a build that
  declares one is accepted, only a submission tells. This is a reading of the guidelines, not a ruling by Apple.

## 3. Settings for which app opens what

### The Default Apps list

- **Documented.** Settings > Apps > Default Apps holds every default a person can set
  ([Change your default apps for features on iPhone and iPad][defaults], published December 18, 2025):
  App Installation (EU, and Japan on iPhone), Browser App, Calling (dialing and call history: EU), Call Filtering,
  Contactless Apps (iPhone, many countries), Email, Keyboards, Messaging (SMS and RCS: EU), Navigation (EU, and
  Japan on iPhone), Passwords & Codes, Translation.
- **Documented.** The iOS 26 iPhone User Guide lists Email, Messaging, Calling, Call Filtering, Browser App,
  Translation, Passwords & Codes, Contactless App and Keyboards
  ([Change the default apps on iPhone, iOS 26][guide26]). The iOS 27 guide adds Media Sharing Extensions ("the
  default app for sending audio and video to compatible devices") and this note: "Some app categories, including
  Maps, Camera, and Music, aren't available in Default Apps and can't be set to a different default"
  ([Change the default apps on iPhone][guide]).
- **Documented.** Apple's page for the EU names the same list for people there: browser, mail, app marketplace,
  contactless, phone calls, messaging, password managers, keyboards, call spam filters, navigation, translation
  ([Changes for apps in the European Union][dma]). Nothing in it is a music or a link kind.
- **Documented.** Each default that is about links is bound to a fixed kind of address, set by Apple, not by the
  person ([Default apps updates][defaultapps]):

  | Default | What iOS sends it | Where |
  | --- | --- | --- |
  | Browser | every `http` and `https` link no installed app claims | everywhere, iOS 14 |
  | Email | `mailto:` links | everywhere, iOS 14 |
  | Messaging | `im:` links | everywhere, iOS 18.2 |
  | Calling | placing calls, in place of Phone or FaceTime | everywhere, iOS 18.2 |
  | Navigation | `geo-navigation://` requests ([navigation][nav]) | EU from iOS 18.4, Japan from iOS 26.2 |

  The rest (keyboards, passwords, call filtering, contactless, translation, app installation, dialing and carrier
  messages) are features, not links.
- **Documented.** The API that tells an app whether it is a default knows one category, `webBrowser`
  ([UIApplication.Category][category], iOS 18.2).

**Inferred.** No iOS setting, in any region, lets a person hand `open.spotify.com` links, song links or any other
kind of web link to an app of their choice. The EU's and Japan's extra defaults (navigation, app installation,
dialing, carrier messages) add no such kind.

### The one per-link choice: the claiming app or the browser

- **Documented.** A long-press on a universal link in Notes shows "the option to open in your app and in the web
  browser". "The option you choose will set the default behavior for your device when following universal links
  from this domain in the future. To change this default choice, repeat the same steps and choose a different
  option" ([TN3155: Debugging universal links][tn3155]).
- **Documented.** A typed address never opens the app: "Entering the URL directly into the web browser's address
  bar will never open the app". A link to the same domain tapped while browsing that domain stays in the browser
  ([TN3155][tn3155], [Allowing apps and websites to link][allow]).
- **Documented.** "It is up to third-party web browsers to enable universal links functionality. Universal links
  may not be enabled in every web browser" ([TN3155][tn3155]).

**Inferred.** The choice is between the music app and the browser, never a third app. It does matter to
[#368](https://github.com/IIxauII/boppin/issues/368): a person who picks the browser for a music app's domain sends
that music app's links to the browser even with the music app installed.

### Could a default-browser app be the route?

- **Documented.** "The system invokes the default web browser in iOS whenever the user opens an HTTP or HTTPS
  link" ([Preparing your app to be the default web browser][browser], iOS 14). A universal link whose app is
  installed doesn't get there (section 1). So the default browser receives a music app's link when that music app
  isn't installed, or when the person chose the browser for its domain.
- **Documented: what being one demands** ([same page][browser]):
  - The managed entitlement `com.apple.developer.web-browser`, given by Apple on request through a form.
  - `http` and `https` in `Info.plist`, and no `UIWebView`.
  - "On launch, the app must provide a text field for entering a URL, search tools for finding relevant links on
    the internet, or curated lists of bookmarks."
  - "The app must navigate directly to the specified destination and render the expected web content. Apps that
    redirect to unexpected locations or render content not specified in the destination's source code don't meet
    the requirements of a default web browser." The exceptions named are parental controls or a locked down mode,
    a safe-browsing warning, and a native sign-in for a site.
  - "Apps that have the `com.apple.developer.web-browser` managed entitlement may not claim to respond to
    Universal Links for specific domains. The system will ignore any such claims." They "can still open Universal
    Links to other apps as usual". [TN3155][tn3155] says the same of "apps registered as browsers".
  - Several privacy keys in `Info.plist` get the app rejected (the whole photo library, always-on location,
    HomeKit, Health, background Bluetooth).
- **Documented.** The EU and Japan show a browser choice screen ([defaults][defaults]); it offers "the main web
  browsers available in their market" ([EU page][dma]).

**Inferred.** This is no route for the boppin app:

- It would have to be a browser people use for the whole web, since the default browser gets every link.
- Sending a music app's link to the Saved music app instead of loading it is the "redirect to unexpected
  locations" the page rules out.
- The boppin app would stop being opened by Claimed links, because iOS ignores a browser's own universal links.
- It would still see nothing when the sender's music app is installed.

## 4. Any other route a link takes that an app can join

- **A Safari web extension**: it acts only on a link that reaches Safari, so not on one iOS hands to an installed
  music app (inferred from section 1). The rest is
  [#368](https://github.com/IIxauII/boppin/issues/368)'s ([Safari web extensions][swe]).
- **A content blocker.**
  - **Documented.** A content blocker gives Safari rules in advance and has "no knowledge of users' history or the
    websites they visit". Its actions are `block`, `block-cookies`, `css-display-none`, `ignore-previous-rules` and
    `make-https` ([Creating a content blocker][cb]).
  - **Inferred.** There is no redirect among them, and a rule runs only on a load inside Safari. A content blocker
    can stop a music app's page from loading, not send the person elsewhere.
- **Shortcuts automations.**
  - **Documented.** The iOS 26 guide's triggers are Time of Day, Alarm, Sleep, Apple Watch Workout and Sound
    Recognition ([Event triggers][sc-event]); Arrive, Leave, Before I Commute and CarPlay; Email and Message
    ([Communication triggers][sc-comm]); Transaction; and Wi-Fi, Bluetooth, Focus, Low Power Mode, Battery Level,
    Charger, NFC, App and Airplane Mode ([Setting triggers][sc-setting]). None fires when a link is opened. The
    iOS 27 guide's list is the same ([Add automations to Shortcuts][sc-add]).
  - **Documented.** App: "Triggers your automation when you open or switch to the selected app"
    ([Setting triggers][sc-setting]). Message: "when you receive a message containing the phrase you've added"
    ([Communication triggers][sc-comm]). Both are on the list of automations that can run without asking
    ([Enable or disable a personal automation][sc-enable]).
  - **Not documented.** Whether a Message automation hands the message's text to the shortcut, and whether an App
    automation learns what the app was opened with. The guide names no input for either.
  - **Inferred.** An App automation runs after the music app has opened and without the link. A Message
    automation on a phrase such as `open.spotify.com` would run when the message arrives, not when the person taps
    the link, and for Messages only. The person builds either one: an app can't add a shortcut to someone's
    library ([#361](https://github.com/IIxauII/boppin/issues/361)).
- **Messages and link previews.**
  - **Documented.** Messages builds a link's preview from the linked page: its title, domain, icon and Open Graph
    tags ([TN3156: Create rich previews for Messages][tn3156]). Link Presentation lets an app fetch that metadata
    and show rich links "inside your app", and give metadata to the share sheet for what it shares itself
    ([Link Presentation][lp]).
  - **Documented.** An iMessage app can show its own interface in Messages, put text, stickers or media into the
    input field, and make and update its own interactive messages ([Messages][msgfw]).
  - **Not documented.** Any way for an app to change the preview of another site's link, to add an action to it,
    or to be told when it is tapped.
  - **Inferred.** Nothing of boppin's can sit on a music app's link in a Messages conversation. What boppin controls
    is the preview of its own short link.
- **Other chat apps.** How a tap on a link is handled starts in the app showing it: it hands the link to iOS, or
  opens a browser of its own (documented for browsers: "It is up to third-party web browsers", [TN3155][tn3155]).
  The boppin app has no part in either (inferred).
- **Network extensions.**
  - **Documented.** A URL filter (iOS 26.0) "examines all URL requests sent via WebKit and the URLSession API" and
    decides "whether to allow or block access to the URL" ([URL filters][urlfilters]). A content filter runs on
    supervised devices, on a child's device through the Screen Time APIs, or per app on managed devices
    ([TN3134: Network Extension provider deployment][tn3134]). A VPN app must "utilize the NEVPNManager API" and
    come from an organization ([guideline 5.4][guidelines]).
  - **Inferred.** None of them is a route. They see connections, and a universal link opens its app with none to
    the music app's site. When the link does load in a browser, a filter can allow or block it, not answer for the
    music app's host.
- **What the site itself offers.** App Clips and Handoff ride on the same association file as universal links
  ([Supporting associated domains][assoc]), and the Smart App Banner is the site's own tag ([WWDC 2019][wwdc19]).
  All three are the music app's company's to set (inferred).
- **What the person starts.** A long-press on the link, then Share, reaches the share sheet, where the boppin app's
  entries get the link. A shortcut the person added can do the same from the share sheet or from what was copied.
  Both are [#361](https://github.com/IIxauII/boppin/issues/361)'s findings and are not catching: the person chooses
  boppin each time.

## 5. Against iOS 26.0

| What | Since | Where | Can it catch a music app's link? |
| --- | --- | --- | --- |
| Universal links, by the association file on the link's host | iOS 9 (through Apple's CDN from iOS 14) | everywhere | No: the file is the music app's company's ([documented][allow]) |
| A music app's own scheme, declared by a second app | any | everywhere | Undefined with the music app installed ([documented][scheme]); a sent link isn't a scheme link (inferred) |
| Default browser | iOS 14 | everywhere; choice screen in the EU and Japan | Only when the music app isn't installed, and only as a real browser ([documented][browser]) |
| Default navigation | iOS 18.4 (EU), iOS 26.2 (Japan) | EU, Japan | No: `geo-navigation://` only ([documented][nav]) |
| Default email, messaging, calling | iOS 14, 18.2, 18.2 | everywhere | No: `mailto:`, `im:`, calls ([documented][defaultapps]) |
| A default for music or for a kind of web link | none, also in the iOS 27 guide | nowhere | Doesn't exist ([documented][guide]) |
| The claiming app or the browser, per domain (long-press) | not dated in the technote | everywhere | Moves a link to the browser, never to a third app ([documented][tn3155]) |
| Content blocker | not checked | everywhere | No: no redirect ([documented][cb]) |
| Shortcuts automation | iOS 26 guide read | everywhere | No trigger for an opened link ([documented][sc-enable]) |
| URL filter | iOS 26.0 | everywhere | No: allow or block ([documented][urlfilters]) |

Everything in the table is within iOS 26.0. Newer than 26.0: navigation as a default in Japan (26.2), and the
iOS 27 guide's Media Sharing Extensions default and its note that Music can't be set.

## What only a real iPhone could confirm

1. **Music app installed.** A tap on a `https://open.spotify.com/track/…` link and on a `https://music.apple.com/…`
   link in Messages, Mail, Notes and each chat app in use: does the music app open with no step between, and
   which chat apps open a browser of their own instead?
2. **Music app not installed.** The same taps: does the link open in the default browser, and what does each music
   app's page do there (try its scheme, offer the App Store, play in the page)?
3. **`music.apple.com` with Apple Music deleted**: where the link goes.
4. **The long-press choice.** After choosing the browser for a music app's domain: does every later tap on that
   domain's links, from every app, go to the browser, and for how long?
5. **A scheme held twice.** With a music app and a second app both declaring its scheme, which one iOS opens, and
   whether that changes with install order. With the music app absent: whether its web page opens the scheme at
   all, and what Safari asks before following it. Whether App Review accepts such a build takes a submission.
6. **A Message automation** on a phrase such as `open.spotify.com`: does the shortcut get the message's text, does
   it run without asking on iOS 26, and does it fire for Messages only?
7. **An App automation** on a music app: does it run when the music app is opened by a link, and does it know the
   link?
8. **The long-press menu on a music app's link** in each chat app: is Share there, and do the boppin app's share
   sheet entries appear ([#361](https://github.com/IIxauII/boppin/issues/361))?

[allow]: https://developer.apple.com/documentation/xcode/allowing-apps-and-websites-to-link-to-your-content
[assoc]: https://developer.apple.com/documentation/xcode/supporting-associated-domains
[adent]: https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.associated-domains
[tn3155]: https://developer.apple.com/documentation/technotes/tn3155-debugging-universal-links
[wwdc19]: https://developer.apple.com/videos/play/wwdc2019/717/
[scheme]: https://developer.apple.com/documentation/xcode/defining-a-custom-url-scheme-for-your-app
[canopen]: https://developer.apple.com/documentation/uikit/uiapplication/canopenurl(_:)
[f71540]: https://developer.apple.com/forums/thread/71540
[f701444]: https://developer.apple.com/forums/thread/701444
[guidelines]: https://developer.apple.com/app-store/review/guidelines/
[defaults]: https://support.apple.com/en-us/121430
[guide]: https://support.apple.com/guide/iphone/change-the-default-apps-iphc57feab64/ios
[guide26]: https://support.apple.com/guide/iphone/change-the-default-apps-iphc57feab64/26/ios/26
[dma]: https://developer.apple.com/support/dma-and-apps-in-the-eu/
[defaultapps]: https://developer.apple.com/documentation/updates/defaultapps
[nav]: https://developer.apple.com/documentation/mapkit/preparing-your-app-to-be-the-default-navigation-app
[category]: https://developer.apple.com/documentation/uikit/uiapplication/category
[browser]: https://developer.apple.com/documentation/xcode/preparing-your-app-to-be-the-default-browser
[swe]: https://developer.apple.com/documentation/safariservices/safari-web-extensions
[cb]: https://developer.apple.com/documentation/safariservices/creating-a-content-blocker
[sc-add]: https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios
[sc-setting]: https://support.apple.com/guide/shortcuts/setting-triggers-apde31e9638b/9.0/ios/26
[sc-comm]: https://support.apple.com/guide/shortcuts/communication-triggers-apdd711f9dff/9.0/ios/26
[sc-event]: https://support.apple.com/guide/shortcuts/event-triggers-apd932ff833f/9.0/ios/26
[sc-enable]: https://support.apple.com/guide/shortcuts/enable-or-disable-a-personal-automation-apd602971e63/9.0/ios/26
[tn3156]: https://developer.apple.com/documentation/technotes/tn3156-create-rich-previews-for-messages
[lp]: https://developer.apple.com/documentation/linkpresentation
[msgfw]: https://developer.apple.com/documentation/messages
[urlfilters]: https://developer.apple.com/documentation/networkextension/url-filters
[tn3134]: https://developer.apple.com/documentation/technotes/tn3134-network-extension-provider-deployment
