# Whether the Android boppin app can catch a music app's link

Research for [#370](https://github.com/IIxauII/boppin/issues/370), part of the map in
[#359](https://github.com/IIxauII/boppin/issues/359): someone is sent a music app's song link (not a boppin short
link), and the song should reach the Saved music app of the boppin app on that phone, with as little of boppin shown
on the way as the phone allows. This file asks whether the Android boppin app can catch such a link when it is opened,
or when someone selects its text. Checked on 2026-12-12 for the Android boppin app's range, API 26 (Android 8) to
API 37 (Android 17), which it targets. Findings only: nothing here is a decision, and nothing was built or run on a
phone or an emulator.

The share sheet, a Quick Settings tile, the clipboard rules and the see-through screen were answered in
[#362](https://github.com/IIxauII/boppin/issues/362)
([`research/android-receiver-tile.md`](https://github.com/IIxauII/boppin/blob/research/android-receiver-tile/research/android-receiver-tile.md));
this file cites it and does not repeat it. boppin's own Claimed links (`boppin.de/s/…`, verified) are not this
question, but section 1.6 says what catching the music apps' links would cost them.

Each claim carries one label:

- **documented**: developer.android.com says so (the page is linked).
- **source**: read from AOSP's source. Links point at the `android-17.0.0_r2` tag unless an older tag is named because
  the behaviour differs there.
- **measured**: read today from a live server.
- **inferred**: reasoned from the facts beside it; stated nowhere.
- **phone**: needs a real phone to settle; listed in [What only a real phone could confirm](#what-only-a-real-phone-could-confirm).

## Answer in short

- **A web link** (`https://open.spotify.com/track/…`). The boppin app may declare any music app's web address
  without owning it; what happens then depends on the Android version and on whether that music app is installed.
  - **Android 12 to 17, the music app not installed**: the link opens in the browser, with no chooser, until the
    person adds that address to boppin under Settings > Apps > boppin > "Open by default" > "Add link". boppin can
    open that screen and can read afterwards which addresses were added; it cannot add one itself. After that, a tap
    on such a link opens boppin directly (documented).
  - **Android 12 to 17, the music app installed**: every music app checked publishes the file that verifies its own
    address (measured), so its links open in it, and Android does not let the person add that address to boppin: in
    the "Add link" list it is greyed out under "Opens in <the music app>". The only way round is to turn off "Open
    supported links" for the music app itself (documented and source). An address already added to boppin is taken
    away again when the music app is installed later (source).
  - **Android 8 to 11**: no approval screen is needed. With the music app not installed, the first tap shows
    Android's chooser, "Open with" boppin or the browser, "Just once" or "Always"; "Always" then covers every address
    boppin declares (source). With the music app installed and verified, the link opens in it and boppin is not
    offered. But on these versions one address boppin can't verify stops Android from verifying any, so declaring
    the music apps' addresses would turn boppin.de's Claimed links back into chooser links on Android 8 to 11
    (documented).
- **A music app's own scheme** (`spotify:track:…`). Any app may declare any scheme; nobody owns one. With two apps
  declaring it, Android shows the chooser, and a saved "Always" for the music app is asked again once boppin is
  installed (documented and source). It catches little: the links people send are web links.
- **Selected text.** An activity declaring `ACTION_PROCESS_TEXT` puts "boppin" in the menu over selected text, from
  API 23, read-only text included. It appears only where the app showing the text uses Android's own selectable
  text (or a web view, or Compose from Foundation 1.9), has not removed such entries, and can see the boppin app. A
  chat app's message bubble is not selectable unless the chat app made it so. From there boppin can open the Saved
  music app without drawing anything: the same see-through screen as #362's share sheet entry (inferred).
- **Lowest API**: declaring addresses and schemes, 1; the chooser's "Always" for a web link, up to 30 only; the
  approval screen and reading its state, 31; `ACTION_PROCESS_TEXT`, 23. See [the table](#routes).
- **Google Play**: no policy page found names an app that declares another company's addresses. Android's own guide
  describes that case as a supported one. The Play policy pages refused automated reading, so this rests on Google's
  search excerpts of them (see 1.8).

## Routes

What of boppin shows assumes the catching activity is see-through and draws nothing while the Worker (boppin's server)
answers, as #362 found for the share sheet; what shows when the song can't open straight away is
[#364](https://github.com/IIxauII/boppin/issues/364)'s question.

| Route | Lowest API | What the person must do | What of boppin shows |
| --- | --- | --- | --- |
| Web link, Android 12–17, music app not installed | 31 for the approval; the declaration itself 1 | Once: reach boppin's "Open by default" screen (boppin can open it), "Add link", tick the addresses, "Add". Then only tap links | A screen of boppin's own that explains the trip to Settings, once. Per link: nothing |
| Web link, Android 12–17, music app installed and verified | 31 | First turn off "Open supported links" for the music app, which stops it opening any of its links; then as above | As above. Not a route boppin can ask for |
| Web link, Android 8–11, music app not installed | 1 | Pick boppin in Android's chooser; "Always" to stop being asked | The chooser's "boppin" row with its icon. Per link after "Always": nothing |
| Web link, Android 8–11, music app installed and verified | 1 | Nothing offered. Only after "Always" was given to boppin elsewhere may boppin win (source, phone) | Nothing |
| The music app's scheme (`spotify:`) | 1 | Pick boppin in the chooser, "Just once" or "Always" | The chooser's "boppin" row. Reaches few links |
| Selected text (`ACTION_PROCESS_TEXT`) | 23 | Select the link's text, open the menu's overflow, tap "boppin" | The menu entry "boppin" (a label, no icon). Then nothing |
| Share sheet entry (#362) | 1 | Share the link, pick boppin's entry | The entry. Then nothing |
| Default browser | 29 to ask for the role; a Settings choice before | Make boppin the phone's browser | boppin for every link the person opens, or a hand-on to a real browser |
| Accessibility service | 4 | Turn the service on in Settings, through Android's warning | Android's own notice that boppin can read the screen |

## 1. Web links

### 1.1 Declaring another company's address

- **documented**: "By design, Android allows multiple apps to register intent filters for the same deep link URI."
  ([Unsafe use of deep links][unsafe]). An intent filter with `ACTION_VIEW`, `CATEGORY_DEFAULT`, `CATEGORY_BROWSABLE`,
  the `https` scheme and a host is all a declaration is ([Create deep links][create]). Nothing at build or install
  time checks who owns the host.
- **documented**: Android's guide has a section for exactly this, "Open domains in your app that your app cannot
  verify": "Your app's main function might be to open links as a third party, without the ability to verify its
  handled domains. If this is the case, explain to users that, at that time when they select a web link, they cannot
  choose between a first-party app and your (third-party) app. Users need to manually associate the domains with your
  third-party app." ([Verify App Links][verify]).
- **source**: which hosts count. From Android 12, for an app targeting 31 or higher, only filters marked
  `android:autoVerify="true"` are sent for verification; a host in a filter without it is never verified and never
  fails ([DomainVerificationCollector.java#73][collector-doc], [#236][collector-internal]). Every host in a filter with
  `CATEGORY_DEFAULT` and a web scheme, verified or not, is one the person may add by hand
  (`collectAllWebDomains`, [#93][collector-all]). The filter also needs `CATEGORY_BROWSABLE` to be opened without a
  chooser ([ResolveInfo.java#199][resolveinfo-auto]).
- **inferred**: the filter can narrow what it takes by path (`/track/`, `/album/`), as boppin.de's own does. Narrowing
  by query string exists only from Android 15 (the manifest's comment on Claimed links says so). Each host is its own
  entry: `open.spotify.com` and `spotify.link` are added separately.

### 1.2 Android 12 to 17: the browser, until the person approves

- **documented**: "Starting in Android 12 (API level 31), a generic web intent resolves to an activity in your app
  only if your app is approved for the specific domain contained in that web intent. If your app isn't approved for
  the domain, the web intent resolves to the user's default browser app instead." Approval is verification, or the
  person associating the app with the domain in system settings ([Android 12 changes][a12-web]). This applies to every
  app, whatever it targets.
- **source**: the rule in code. Apps that match the link are sorted into browsers and others; the others are cut down
  to those approved for the host; "If no apps are approved for the domain, resolve only to browsers"
  ([CrossProfileIntentResolverEngine.java#492, #561][xp-filter]). So there is no chooser listing boppin: an unapproved
  boppin is simply not a candidate. The same code is in the first Android 12 release
  ([android-12.0.0_r1 DomainVerificationService.java#1538][dvs-12]).
- **source**: two cases skip that rule. An intent that names boppin's package goes to boppin, approved or not, and so
  does a link when boppin is the only app on the phone that matches it, which a phone with a browser never is
  ([CrossProfileIntentResolverEngine.java#407][xp-single]).
- **documented**: the behaviour-change pages for Android 13, 14, 15, 16 and 17 list nothing that changes how a web
  link is resolved ([13][a13-all], [14][a14-all], [15][a15-all], [16][a16-all], [17][a17-all], and each release's page
  for apps targeting it). Android 15 added finer path and query rules, in the manifest for any filter and in the
  verification file for a verified host ([About App Links][about]); they change which of a host's links match, not
  who may be approved for the host.

### 1.3 How the person approves, and how far boppin can lead them

- **documented**: the screen is "Open by default" in the app's page in system settings. It holds a switch, "Open
  supported links", and under "Links to open in this app" the hosts with a checkbox each. "They can also select **Add
  link** to add domains … When users later select any link within the domains that they add, the link opens in your
  app automatically." The "Add link" dialog lists one checkbox per host, with "Cancel" and "Add"
  ([Verify App Links][verify]).
- **source**: AOSP's Settings app, which a phone maker may replace: "Add link" lists the hosts the app declares that
  are not yet approved (`DOMAIN_STATE_NONE`), and is greyed out once none are left
  ([AppLaunchSettings.java#346][settings-add]). Its strings are "Open by default", "Open supported links", "Add link",
  "Add" ([strings.xml#11460][settings-strings]).
- **documented**: boppin can open that screen: an intent with `Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS` and the
  data `package:de.boppin`. The guide asks the app to explain first: "Before you make this request for domain approval,
  provide some context for the user." ([Verify App Links][verify]). The constant's own text warns "In some cases, a
  matching Activity may not exist, so ensure you safeguard against this."
  ([Settings.java#738][settings-action]). **source**: it is new in API 31: absent from Android 11's public API list,
  present in Android 12's ([android-11 current.txt][api-11], [android-12 current.txt][api-12]).
- **documented**: boppin lands the person on the screen, not in the "Add link" dialog; from there it is two taps and
  the checkboxes. boppin can't tick them: the methods that set a selection are for the system alone
  (**source**: `setDomainVerificationUserSelection` is a system API behind
  `UPDATE_DOMAIN_VERIFICATION_USER_SELECTION`, [DomainVerificationManager.java#385][dvm-set]).
- **documented**: boppin can read the result. `DomainVerificationManager.getDomainVerificationUserState(packageName)`
  gives, for its own package, each declared host as `DOMAIN_STATE_NONE`, `DOMAIN_STATE_SELECTED` (added by the person)
  or `DOMAIN_STATE_VERIFIED`, and `isLinkHandlingAllowed()` for the switch
  ([DomainVerificationUserState][dvus], [Verify App Links][verify]). It is the one public method of that class, API 31
  ([DomainVerificationManager][dvm-ref]). So boppin can show which music apps' links it now catches, and notice when
  one was taken away.
- **inferred**: boppin can't learn why a host is still `DOMAIN_STATE_NONE`. Asking who else owns a host
  (`getOwnersForDomain`) is a system API ([DomainVerificationManager.java#441][dvm-owners]). Whether the music app is
  installed, boppin could only learn with a `<queries>` entry for it, which the app has none of today.
- **documented**: the switch covers all of the app's links at once: "the toggle affects **all** links and is not
  based on the verification state of the domains" ([DomainVerificationUserState][dvus]). Turning it off for boppin
  also turns off its Claimed links.

### 1.4 When the music app is installed and verified for the same address

- **documented**: "On a given device, only one app at a time can be associated with a particular domain. If another
  app is already verified for the domain, the user must first disassociate that other app with the domain before they
  can associate your app with the domain." ([Verify App Links][verify]). And: "only a single application can be
  approved for a domain unless the applications are both approved. If another application is approved, the user will
  not be allowed to enable the domain." ([DomainVerificationUserState][dvus]).
- **source**: approval has levels, and a link goes to the app with the highest: verified beats added by the person
  ([DomainVerificationService.java#1671][dvs-filter], [#1927][dvs-level]). Adding a host fails with
  `ERROR_UNABLE_TO_APPROVE` while another app holds a higher level for it ([#760][dvs-revoke]): "another application
  has been granted a higher approval, usually through domain verification, and the target package is unable to
  override it" ([DomainVerificationManager.java#110][dvm-error]).
- **source**: in AOSP's Settings the host is then shown greyed out in the "Add link" dialog, with the line "Opens in
  <app>" under it ([SupportedLinkWrapper.java#52][settings-wrapper], [strings.xml#11505][settings-subtext]). A host
  that another app holds only because the person added it there is not greyed out: adding it to boppin takes it from
  that app.
- **source**: the way round is the music app's own switch. With "Open supported links" off for the music app, its
  approval counts as none ([DomainVerificationService.java#2002][dvs-level]), and the host can be added to boppin. The
  music app then opens none of its links from outside, which is a lot to ask of someone for one feature (inferred).
- **source**: the order of installing matters. When a host becomes verified for one app, Android removes that host
  from every other app's hand-added list ([DomainVerificationService.java#453, #574][dvs-remove]).
  **documented** the same way: `DOMAIN_STATE_SELECTED` "may be reset to `DOMAIN_STATE_NONE` if another application is
  selected or verified for the same domain" ([DomainVerificationUserState][dvus]). So someone who added
  `open.spotify.com` to boppin and installs Spotify later loses that entry without a notice.
- **measured** (2026-12-12, one GET each of `https://<host>/.well-known/assetlinks.json`): every host tried serves a
  file naming its own Android app: `open.spotify.com`, `spotify.link`, `music.apple.com`, `www.deezer.com`,
  `link.deezer.com`, `music.youtube.com`, `youtu.be`, `tidal.com`, `soundcloud.com`, `on.soundcloud.com`,
  `music.amazon.com`, `open.qobuz.com`, `audiomack.com`. Not tried: QQ Music and Bandcamp. Whether each app's manifest
  asks for the verification, and for which paths, was not read.
- **inferred**: so on Android 12 and up this route works for exactly the case the map names: the sender's music app
  is not on the phone, and its link would otherwise open in the browser. Where that music app is installed, its link
  opens there, and boppin has no part unless the person switches the music app's links off.
- **documented**: where verification can't run, nothing is verified: App Links need "devices that have Google
  services" ([App Links overview][overview]). On such a phone the music app is not verified either, and its host
  can be added to boppin (inferred, phone).

### 1.5 Android 8 to 11: the chooser, and "Always"

- **documented**: "on Android 12 and higher, web links that are not verified App Links will generally open in a web
  browser by default, whereas on previous versions, a disambiguation dialog might have appeared if an app could handle
  the web link." In the dialog "the user can also select an app as the default for this type of link. Once the user
  sets a default, the system no longer shows the dialog" ([Create deep links][create]).
- **source** (android-11.0.0_r1; android-8.0.0_r1 has the same code): each app that matches the link has one state for
  all its web links: always, ask, never, or undefined. If any matching app is "always", only those are kept. Otherwise
  every undefined or "ask" app is listed together with the default browser, "as we want them to appear in the
  disambiguation dialog" ([android-11 PackageManagerService.java#7644, #7712][pms-11-filter],
  [android-8 #7298, #7366][pms-8-filter]). An app whose verification failed, or that asked for none, stays undefined
  ([android-11 #1407][pms-11-resp]). So:
  - music app not installed: the chooser, with boppin and the browser;
  - music app installed, not verified on that phone: the chooser, with boppin, the music app and the browser;
  - music app installed and verified ("always"): it opens, and boppin is not offered.
- **source**: "Always" in the chooser sets the picked app's state to always for the whole package, not for the one
  host ([android-11 ResolverActivity.java#1200][resolver-11], [android-8 ResolverActivity.java#787][resolver-8]). After
  one "Always" for boppin, every host boppin declares opens in boppin without a chooser. Android 17's chooser no
  longer has that step ([ResolverActivity.java#1606][resolver-17]): from 12 the approval screen is the only way.
- **source**, **phone**: when two matching apps are both "always", they are ordered by when each became so, "prefer
  newly-enabled over earlier-enabled" ([android-11 PackageManagerService.java#7685][pms-11-order]). Read literally, a
  boppin given "Always" after the music app was verified would then take the music app's links too, on Android 8 to
  11. This was read from source only and needs a phone.
- **source**: the same state is in Settings on these versions: Apps > boppin > "Open by default" > "Open supported
  links", with "Allow app to open supported links", "Ask every time" and "Don't allow app to open links" (Android 11's
  words, [android-11 AppLaunchSettings.java#100][settings-11]). There is no per-host list before Android 12.
  `ACTION_APP_OPEN_BY_DEFAULT_SETTINGS` does not exist there; `ACTION_APPLICATION_DETAILS_SETTINGS` (API 9) opens the
  app's page one tap above it (inferred).

### 1.6 What declaring the music apps' addresses costs Claimed links on Android 8 to 11

- **documented**: "On Android 11 (API level 30) and lower, the system establishes your app as the default handler for
  the specified URL patterns only if it finds a matching Digital Asset Links file for *all* hosts in the manifest."
  ([Verify App Links][verify]). And: "For testing purposes, you might intentionally add non-verifiable links. Keep in
  mind that, on Android 11 and lower, these links cause the system to not verify **all** Android App Links for your
  app." ([Troubleshoot App Links][troubleshoot]).
- **source**: once one filter asks for verification, Android 8 to 11 verify the hosts of every web filter in the
  package, marked `autoVerify` or not ("autoVerify requested, processing all filters"), and the answer is one yes or
  no for the package ([android-11 PackageManagerService.java#17942, #17970, #1361][pms-11-verify],
  [android-8 #18319][pms-8-verify]).
- **inferred**: boppin can't pass verification for `open.spotify.com`. With the music apps' hosts in the manifest,
  boppin.de fails with them on Android 8 to 11, and a Claimed link there stops opening the boppin app directly: it
  shows the chooser (boppin or the browser) until the person picks "Always". On Android 12 and up nothing changes for
  Claimed links, as the music hosts sit in a filter without `autoVerify` (1.1).
- **inferred**, **phone**: the manifest's way of switching a claim on per Android version (an `activity-alias` with
  `android:enabled` from a resource) may not keep the music hosts out of that check: the loops go over every activity
  and alias of the package and never look at `enabled`. A phone on Android 8 to 11 has to show whether a switched-off
  alias's hosts are verified.

### 1.7 Where the tap happens, and what boppin does with the link

- **inferred**: all of section 1 is about a link that an app hands to Android with a plain `ACTION_VIEW`. A chat app
  that opens links in a browser of its own never asks Android, and a link followed inside a browser is the browser's
  call. Which chat apps hand a tap to Android was looked at for Claimed links in
  [`docs/research/link-opening.md`](https://github.com/IIxauII/boppin/blob/research/link-opening/docs/research/link-opening.md)
  (a lead, from apps' sources and reports, not re-checked here).
- **documented**: an app may ask for "no browser": with `FLAG_ACTIVITY_REQUIRE_NON_BROWSER` (API 30) the start fails
  when only a browser would open the link ([package visibility use cases][pv-cases]). A boppin approved for the host
  is a non-browser match, so such a tap reaches boppin too (inferred).
- **inferred**: a caught link starts boppin's activity as any Claimed link does. That activity can be see-through and
  draw nothing while the Worker answers, then open the Saved music app and finish, as #362 found for the share sheet
  entry; it may start the music app because its window is in front ([background starts][bal]). **source**: a
  see-through window gets no launch splash on Android 12 and up either: "If this is a translucent window, then don't
  show a starting window" ([ActivityRecord.java#2425][ar-starting]).
- **inferred**: one trap. boppin opens the Saved music app's link with a plain `ACTION_VIEW` (`LinkOut.kt`), and
  Android does not leave the sender out of the candidates. If the person added the Saved music app's own host to
  boppin (possible when that music app is not installed, or not verified), the link comes straight back to boppin.
  Android's guide names the answer: "consider introducing a dialog or trampoline activity that allows the user to open
  the link in the first-party app … acting as a proxy", with package visibility into the apps that match
  ([Verify App Links][verify]). boppin would have to send such a link to the browser by package, or not offer the
  Saved music app's own host for adding.

### 1.8 Google Play policy

- **not documented**: no Play policy text found names declaring another company's web addresses, or schemes, in an
  intent filter. The Developer Policy Center's overview has no such entry ([Policy Center][play-center]).
- **not read at the source**: Play's policy and Play Console help pages (`support.google.com`) answered automated
  requests with a block page on 2026-12-12, so they were read only through Google's search excerpts. Those excerpts
  give the Device and Network Abuse policy as forbidding apps that "interfere with, disrupt, damage, or access in an
  unauthorized manner the user's device, other devices or computers, servers, networks, APIs, or services, including
  but not limited to other apps on the device" ([Device and Network Abuse][play-dna]), and the Play Console's "Deep
  links" page as listing each declared domain as "OK" or "Not OK" ([Verify and maintain deep links][play-dl]). Whether
  a "Not OK" domain only warns or blocks a release, the excerpts do not say.
- **inferred**: a link the person approved for boppin in Android's own settings, on the route Android's guide
  describes for third-party apps (1.1), is hard to read as interfering with the music app. That is a reading, not a
  ruling: Play's review decides, and the owner should read the two pages in a browser before a spec relies on this.

## 2. The music apps' own schemes

- **documented**: a custom scheme link "can still trigger the disambiguation dialog if another app registers the same
  custom scheme". Android routes a link in this order: the person's default app for it if one was set, the only app
  that can open it, else the chooser ([Create deep links][create]). No registry or owner of a scheme exists; verified
  links are Android's answer to that ([Unsafe use of deep links][unsafe]).
- **source**: the approval rule of section 1 is for web links only (`intent.hasWebURI()`,
  [CrossProfileIntentResolverEngine.java#407][xp-single]). For `spotify:` every matching app stays a candidate on
  every version, 8 to 17. With two, Android looks for a saved choice and otherwise starts the chooser
  ([ResolveIntentHelper.java#152][rih-best]).
- **source**: a saved "Always" holds only while the set of matching apps is the one it was saved for: "If the result
  set is different from when this was created, and is not a subset of the preferred set, we need to clear it and
  re-ask the user their preference" ([ComputerEngine.java#3550][ce-sameset]; the same in
  [android-8 PackageManagerService.java#6742][pms-8-sameset]). So installing a boppin that declares `spotify:` makes
  Android ask again on the next `spotify:` link, even where the music app was the saved choice (inferred from that
  rule).
- **inferred**: where the music app was the only app for its scheme, its links opened without a question; with boppin
  declaring the scheme, each such link shows "Open with" until the person picks "Always". That is a chooser added to
  the music app's own flows, for people who never asked boppin for it.
- **inferred**: an intent that names a package goes to that package alone, so a `spotify:` link sent that way never
  reaches boppin.
- **inferred**: the reach is small. A link someone sends in a chat is the music app's web link; boppin's paste rules
  read `spotify:track:<id>` too, but the other music apps' links it reads are all web links
  (`libs/paste/src/music-apps/`). A scheme link mostly comes from the music app's own web page, on a phone where that
  music app is installed.
- Lowest API: 1. Play policy: as 1.8, nothing found.

## 3. Selected text

### 3.1 What boppin declares and receives

- **documented**: `ACTION_PROCESS_TEXT`: "Activity Action: Process a piece of text. Input: `EXTRA_PROCESS_TEXT`
  contains the text to be processed. `EXTRA_PROCESS_TEXT_READONLY` states if the resulting text will be read-only.
  Output: `EXTRA_PROCESS_TEXT` contains the processed text." ([Intent][intent-ref]). **source**: API 23: absent from
  Android 5.1's public API list, present in Android 6.0's ([android-5.1.1 current.txt][api-22],
  [android-6.0.0 current.txt][api-23]).
- **source**: the activity is found by the action and the type `text/plain`, must be exported, and is listed under its
  own label (`ProcessTextIntentActionsHandler`: `onInitializeMenu`, `loadSupportedActivities`,
  `isSupportedActivity`, from [Editor.java#8063][editor-pt]). The label is text only; the entries are put in the
  menu's overflow (`SHOW_AS_ACTION_NEVER`), after Android's own.
- **source**: the selected text arrives in `EXTRA_PROCESS_TEXT`. It is what the person selected, no more: a whole
  message with a link in it, or part of a link. boppin's paste rules already find a link inside text; half a link
  ends in a refusal (inferred).

### 3.2 Which apps and text fields show it

- **source**: Android's own text view adds the entries whenever its selection menu opens and `canProcessText()` holds:
  the view has an id and the text may be shared (something is selected, and it is not a password)
  ([Editor.java#4725][editor-init], [TextView.java#15867][textview-can]). This is the same on Android 8
  ([android-8.0.0_r1 Editor.java#6331][editor-8]).
- **source**: read-only text counts. For text that can't be edited the intent carries
  `EXTRA_PROCESS_TEXT_READONLY = true` (`createProcessTextIntentForResolveInfo`, same class); boppin replaces nothing,
  so both kinds suit it.
- **source**: but text must be selectable at all. "The default is `false`, meaning that the content is not
  selectable" ([TextView.java#8993][textview-selectable]). A chat app's message bubble shows boppin's entry only if the
  chat app made its message text selectable with Android's own text view and kept Android's menu. A chat app that
  answers a long press with a menu of its own (copy, reply, forward) shows none of this (inferred). One chat app's
  source as an example: Signal for Android makes a message's text selectable only on its message details screen
  ([ConversationItem.java][signal-item], `main` on 2026-12-12).
- **source**: an app can take the entries out again: its own callback may refuse the menu before they are added, and
  is handed the finished menu each time it is prepared, where it may remove items
  ([Editor.java#4725][editor-init], [#4815][editor-prepare]).
- **documented**: an app targeting Android 11 or higher sees only the apps its manifest asks to see, and Android's
  guide tells it what to add for this menu: "If this toolbar shows custom actions from other apps, include the
  following `<intent>` element", with the `PROCESS_TEXT` action and `text/plain`
  ([package visibility use cases][pv-cases]). **source**: the text view asks through the showing app's own package
  manager (`loadSupportedActivities`, [Editor.java#8063][editor-pt]), and the files read hold no exception for it. So
  in an app without that entry, boppin is not listed, however the text view is set up (inferred, phone).
- **source** (Chromium `main`, 2026-12-12): text selected on a web page, in Chrome or in an app's web view, gets the
  same entries from the same query, exported activities only, never for a password field, and only when the app
  holding the web view allows text processing ([SelectActionMenuHelper.java#288][chromium-menu]).
- **documented**: Compose text is not selectable unless wrapped in a `SelectionContainer`
  ([Compose text][compose-select]), and Compose shows `PROCESS_TEXT` entries only from Foundation 1.9
  ("Introduced `ProcessTextKey` on Android used for context menu items that's added for `PROCESS_TEXT` intent
  actions", [1.9.0-alpha04][compose-rel]). An app on an older Compose shows none (inferred).
- **phone**: which chat, mail and browser apps people use show the entry, where in the menu it sits, and whether a
  phone maker's menu trims it.

### 3.3 Opening the Saved music app from there, drawing nothing

- **source**: the entry starts boppin's activity with `startActivityForResult` from the showing app
  (`fireIntent`, [Editor.java#8063][editor-pt]), so the activity opens on top of that app, in its task.
- **inferred**: from there it is #362's share sheet case. A see-through theme with no content draws nothing while the
  Worker answers; `Theme.NoDisplay` can't wait, since such an activity must finish before `onResume()` ends
  ([Activity.java#9533][act-nd]).
- **documented**: the start of the music app is allowed because "The app has a visible window, such as an activity in
  the foreground" ([background starts][bal]). **source**: the check also passes for a process with "an activity in
  any foreground task", and for a short time after one of its activities started or finished
  ([BackgroundLaunchProcessController.java#159, #168][bal-proc]). **inferred**, **phone**: that a see-through window
  that drew nothing counts as visible; the same open point as in #362.
- **documented**: Android 15's rules against one app's activity starting another inside someone else's task apply
  only where an app opts in, from target API 37 ([background starts][bal]). **inferred**: boppin's activity is the
  top one in the task when it starts the music app, which those rules allow.
- **source**: boppin should hand nothing back. A result is pasted into editable text, and for read-only text Android
  shows it as a toast; with no result the selection is only dropped ([TextView.java#2374][textview-result]).
- **inferred**: when the selected link is already the Saved music app's, there is nothing to ask the Worker and the
  activity can open it at once (this depends on the rule,
  [#360](https://github.com/IIxauII/boppin/issues/360)).

## 4. Other routes on a link's way, in short

- **The share sheet**: answered in #362. It needs no approval, no clipboard and works from Android 8; the person has
  to share the link instead of tapping it.
- **Being the default browser**. Every web link no app is approved for goes to the default browser (1.2), so a boppin
  holding that role would get every music link whose music app is missing, with no per-host approval. It would also
  get every other link the person opens, and would have to pass those to a real browser or be one. The role needs an
  activity that takes `http` and `https` links for any host ([IntentFilter.java#686][if-browser],
  [roles.xml#194][roles]) and can be asked for with `RoleManager.createRequestRoleIntent(ROLE_BROWSER)` from API 29
  ([RoleManager][rolemanager]); before that the person sets it in Settings. Not looked at further.
- **An accessibility service** can read the text on screen and see taps
  ([accessibility service guide][a11y]), so it could notice a music link before or as it is opened. It demands the
  person turn it on behind Android's warning, and Play's policy for the AccessibilityService API (read through search
  excerpts only, see 1.8) asks for a declaration in Play Console, a disclosure in the app and consent, and keeps the
  accessibility-tool label for apps built for people with disabilities ([AccessibilityService API policy][play-a11y]).
  A large demand for one link.
- **A notification listener** could read a chat app's notification with the link in it and post one of its own. It
  reads every notification on the phone and catches no tap. Not looked at further.
- **The selection menu's own "Open"** on a selected link: Android's menu offers an action for a link it recognises
  ([Editor.java#4564][editor-assist]). Which app it opens was not traced; if it is a plain `ACTION_VIEW`, it follows
  section 1 (inferred).
- **A browser extension** catches the link where it lands when the music app is missing: in the browser. That is
  [#368](https://github.com/IIxauII/boppin/issues/368)'s question.

## Lowest API for each piece

| Piece | Lowest API | Notes |
| --- | --- | --- |
| Intent filter for a web host or a scheme | 1 | Unverified web hosts: chooser up to API 30, browser from 31 ([Create deep links][create]) |
| The chooser's "Always" approving a web link | 23–30 | Per package; gone from 31 ([android-11 ResolverActivity][resolver-11]) |
| Adding a host by hand under "Open by default" | 31 | [Android 12 changes][a12-web] |
| `Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS` | 31 | [android-12 current.txt][api-12] |
| `DomainVerificationManager.getDomainVerificationUserState` | 31 | [android-12 current.txt][api-12] |
| Only `autoVerify` filters are verified | 31, for apps targeting 31+ | All web filters up to API 30 ([collector][collector-doc]) |
| `FLAG_ACTIVITY_REQUIRE_NON_BROWSER` | 30 | Absent in [android-10][api-29], present in [android-11][api-11] |
| `ACTION_PROCESS_TEXT`, `EXTRA_PROCESS_TEXT_READONLY` | 23 | [android-6.0.0 current.txt][api-23] |
| Package visibility limits who lists boppin | 30, for the showing app | [package visibility use cases][pv-cases] |
| `RoleManager.ROLE_BROWSER` | 29 | [android-10 current.txt][api-29] |

All of it is inside the boppin app's range. The splits that matter are 30/31 (chooser against approval screen, and
all-hosts against per-filter verification) and nothing else: Android 13 to 17 changed none of this.

## What only a real phone could confirm

1. Android 12+: the path from `ACTION_APP_OPEN_BY_DEFAULT_SETTINGS` to a ticked host on a Pixel and on a phone whose
   maker replaced the Settings app: the words on screen, the number of taps, and that the intent opens at all.
2. Android 12+: with a music app installed, that its host is greyed out under "Opens in …" in boppin's "Add link"
   dialog, and that turning off the music app's "Open supported links" frees it.
3. Android 12+: a host added to boppin, then the music app installed: is the entry gone, and when (at install, or
   once verification finishes)?
4. Android 8 to 11: with the music apps' hosts declared, does a boppin.de Claimed link show the chooser? And does a
   switched-off `activity-alias` keep its hosts out of the verification?
5. Android 8 to 11: after "Always" for boppin, does a link of an installed, verified music app open in boppin or in
   the music app?
6. Which apps hand a tapped music link to Android at all (chat apps, mail, the browser's own pages), on each version.
7. A caught link with a see-through activity: nothing drawn, no splash, no dim; and the start of the Saved music app
   after a wait of a few seconds is not blocked ("Background activity launch blocked!" in logcat).
8. A link whose host boppin is approved for, opened by boppin itself: does it come back to boppin (1.7)?
9. `spotify:`: who sends such a link as a plain intent, and what the chooser looks like once boppin declares the
   scheme next to the installed music app.
10. Selected text: in which apps "boppin" appears (chat apps' message bubbles, mail, Chrome, a web view), where in
    the menu, on Android 8 and on current Android, and on a phone whose maker changed the menu.
11. Selected text: the see-through activity started from the menu opens the Saved music app and leaves the first app
    as it was, selection dropped, no toast.
12. Google Play: whether a release that declares the music apps' hosts passes review, and what the Play Console's
    "Deep links" page says about them.

## Sources

- Android documentation: [Verify App Links][verify], [Create deep links][create], [App Links overview][overview],
  [About App Links][about], [Troubleshoot App Links][troubleshoot], [Android 12 changes for all apps][a12-web],
  [Unsafe use of deep links][unsafe], [DomainVerificationUserState][dvus], [DomainVerificationManager][dvm-ref],
  [Intent][intent-ref], [package visibility use cases][pv-cases], [background activity starts][bal],
  [Compose text][compose-select], [Compose Foundation releases][compose-rel], [RoleManager][rolemanager],
  [accessibility service guide][a11y], and the behaviour-change pages for Android 13 to 17 linked above.
- AOSP `platform/frameworks/base`, `platform/packages/apps/Settings` and `platform/packages/modules/Permission` at
  the tag `android-17.0.0_r2`; `android-12.0.0_r1`, `android-11.0.0_r1` and `android-8.0.0_r1` where linked; the
  public API lists (`current.txt`) at the tags named, for when an API appeared.
- Chromium `main` and Signal for Android `main`, one file each, read on 2026-12-12.
- Google Play: the [Policy Center][play-center] overview was read; the policy and help pages on `support.google.com`
  were not readable by an automated request and are quoted from Google's search excerpts only.
- The music apps' `assetlinks.json` files, one GET each on 2026-12-12.

[verify]: https://developer.android.com/training/app-links/verify-android-applinks
[create]: https://developer.android.com/training/app-links/create-deeplinks
[overview]: https://developer.android.com/training/app-links
[about]: https://developer.android.com/training/app-links/about
[troubleshoot]: https://developer.android.com/training/app-links/troubleshoot
[a12-web]: https://developer.android.com/about/versions/12/behavior-changes-all#web-intent-resolution
[a13-all]: https://developer.android.com/about/versions/13/behavior-changes-all
[a14-all]: https://developer.android.com/about/versions/14/behavior-changes-all
[a15-all]: https://developer.android.com/about/versions/15/behavior-changes-all
[a16-all]: https://developer.android.com/about/versions/16/behavior-changes-all
[a17-all]: https://developer.android.com/about/versions/17/behavior-changes-all
[unsafe]: https://developer.android.com/privacy-and-security/risks/unsafe-use-of-deeplinks
[dvus]: https://developer.android.com/reference/android/content/pm/verify/domain/DomainVerificationUserState
[dvm-ref]: https://developer.android.com/reference/android/content/pm/verify/domain/DomainVerificationManager
[intent-ref]: https://developer.android.com/reference/android/content/Intent#ACTION_PROCESS_TEXT
[pv-cases]: https://developer.android.com/training/package-visibility/use-cases
[bal]: https://developer.android.com/guide/components/activities/background-starts
[compose-select]: https://developer.android.com/develop/ui/compose/text/user-interactions
[compose-rel]: https://developer.android.com/jetpack/androidx/releases/compose-foundation#1.9.0-alpha04
[rolemanager]: https://developer.android.com/reference/android/app/role/RoleManager#ROLE_BROWSER
[a11y]: https://developer.android.com/guide/topics/ui/accessibility/service
[play-center]: https://play.google/developer-content-policy/
[play-dna]: https://support.google.com/googleplay/android-developer/answer/16559646
[play-dl]: https://support.google.com/googleplay/android-developer/answer/12463044
[play-a11y]: https://support.google.com/googleplay/android-developer/answer/10964491
[collector-doc]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/pm/verify/domain/DomainVerificationCollector.java#73
[collector-all]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/pm/verify/domain/DomainVerificationCollector.java#93
[collector-internal]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/pm/verify/domain/DomainVerificationCollector.java#236
[resolveinfo-auto]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/content/pm/ResolveInfo.java#199
[xp-filter]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/pm/CrossProfileIntentResolverEngine.java#492
[xp-single]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/pm/CrossProfileIntentResolverEngine.java#407
[dvs-12]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-12.0.0_r1/services/core/java/com/android/server/pm/verify/domain/DomainVerificationService.java#1538
[dvs-filter]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/pm/verify/domain/DomainVerificationService.java#1671
[dvs-level]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/pm/verify/domain/DomainVerificationService.java#1927
[dvs-revoke]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/pm/verify/domain/DomainVerificationService.java#760
[dvs-remove]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/pm/verify/domain/DomainVerificationService.java#453
[dvm-error]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/content/pm/verify/domain/DomainVerificationManager.java#110
[dvm-set]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/content/pm/verify/domain/DomainVerificationManager.java#385
[dvm-owners]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/content/pm/verify/domain/DomainVerificationManager.java#441
[settings-action]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/provider/Settings.java#738
[settings-add]: https://android.googlesource.com/platform/packages/apps/Settings/+/refs/tags/android-17.0.0_r2/src/com/android/settings/applications/intentpicker/AppLaunchSettings.java#346
[settings-wrapper]: https://android.googlesource.com/platform/packages/apps/Settings/+/refs/tags/android-17.0.0_r2/src/com/android/settings/applications/intentpicker/SupportedLinkWrapper.java#52
[settings-strings]: https://android.googlesource.com/platform/packages/apps/Settings/+/refs/tags/android-17.0.0_r2/res/values/strings.xml#11460
[settings-subtext]: https://android.googlesource.com/platform/packages/apps/Settings/+/refs/tags/android-17.0.0_r2/res/values/strings.xml#11505
[settings-11]: https://android.googlesource.com/platform/packages/apps/Settings/+/refs/tags/android-11.0.0_r1/src/com/android/settings/applications/AppLaunchSettings.java#100
[pms-11-filter]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-11.0.0_r1/services/core/java/com/android/server/pm/PackageManagerService.java#7644
[pms-11-order]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-11.0.0_r1/services/core/java/com/android/server/pm/PackageManagerService.java#7685
[pms-11-resp]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-11.0.0_r1/services/core/java/com/android/server/pm/PackageManagerService.java#1407
[pms-11-verify]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-11.0.0_r1/services/core/java/com/android/server/pm/PackageManagerService.java#17942
[pms-8-filter]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-8.0.0_r1/services/core/java/com/android/server/pm/PackageManagerService.java#7298
[pms-8-verify]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-8.0.0_r1/services/core/java/com/android/server/pm/PackageManagerService.java#18319
[pms-8-sameset]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-8.0.0_r1/services/core/java/com/android/server/pm/PackageManagerService.java#6742
[resolver-11]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-11.0.0_r1/core/java/com/android/internal/app/ResolverActivity.java#1200
[resolver-8]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-8.0.0_r1/core/java/com/android/internal/app/ResolverActivity.java#787
[resolver-17]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/com/android/internal/app/ResolverActivity.java#1606
[rih-best]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/pm/ResolveIntentHelper.java#152
[ce-sameset]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/pm/ComputerEngine.java#3550
[ar-starting]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/wm/ActivityRecord.java#2425
[editor-pt]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/widget/Editor.java#8063
[editor-init]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/widget/Editor.java#4725
[editor-prepare]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/widget/Editor.java#4815
[editor-assist]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/widget/Editor.java#4564
[editor-8]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-8.0.0_r1/core/java/android/widget/Editor.java#6331
[textview-can]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/widget/TextView.java#15867
[textview-selectable]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/widget/TextView.java#8993
[textview-result]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/widget/TextView.java#2374
[act-nd]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/app/Activity.java#9533
[bal-proc]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/services/core/java/com/android/server/wm/BackgroundLaunchProcessController.java#159
[if-browser]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-17.0.0_r2/core/java/android/content/IntentFilter.java#686
[roles]: https://android.googlesource.com/platform/packages/modules/Permission/+/refs/tags/android-17.0.0_r2/PermissionController/res/xml/roles.xml#194
[api-22]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-5.1.1_r1/api/current.txt
[api-23]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-6.0.0_r1/api/current.txt
[api-29]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-10.0.0_r1/api/current.txt
[api-11]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-11.0.0_r1/api/current.txt
[api-12]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-12.0.0_r1/core/api/current.txt
[chromium-menu]: https://chromium.googlesource.com/chromium/src/+/refs/heads/main/content/public/android/java/src/org/chromium/content/browser/selection/SelectActionMenuHelper.java#288
[signal-item]: https://github.com/signalapp/Signal-Android/blob/main/app/src/main/java/org/thoughtcrime/securesms/conversation/ConversationItem.java
