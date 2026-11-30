# What the App Store and Google Play require of a free app before it can be listed

Research for [#5](https://github.com/IIxauII/boppin/issues/5), part of the map in [#2](https://github.com/IIxauII/boppin/issues/2).

Every source below was read on **2026-11-30**; the numbered list is at the end. Store rules change often: re-read the linked page before acting on a number. Where a store publishes no ruling for boppin's exact case, the text says **Reading:** and gives the definition it rests on. Nothing here is legal advice.

The app this is about: free, no accounts, no purchases, no ads, no analytics, native on iOS and Android, sending a shared or pasted song link and typed song-search words to boppin's own server, and showing a bop's links to other music apps.

## Short answer

- **Nothing in either store's terms stops a sole copyright holder from publishing their own AGPL-3.0 code.** The known conflicts (GNU Go, VLC) were third parties distributing other people's GPL code. The condition is that it stays the owner's own code: outside contributions without a grant, or copyleft dependencies in the apps, bring the conflict back.
- **Both stores need a trader or non-trader declaration before anything ships.** Apple asks at first submission; Google asks every new account at creation. A non-trader publishes no contact details beyond what the account type already shows, and EU buyers are told consumer law does not apply. A trader's address, phone number and email are published.
- **Google's closed test gates the Android release on the calendar**: a personal account created after 13 November 2023 needs 12 testers opted in for 14 days in a row, then a production-access application whose review usually takes up to 7 days. The store listing and every declaration must be complete before that test can start.
- **The listing needs little artwork.** Apple: a 1024 x 1024 px icon in the build and one set of iPhone screenshots. Google: a 512 x 512 px icon, a 1024 x 500 px feature graphic and two phone screenshots. Preview videos are optional on both.
- **`boppin.de/privacy` exists but does not yet meet the stores' rules**: it has no contact point and no developer details, describes the website and not the apps, and each app must link to it from inside the app.
- **The main review risks are Apple's guidelines 4.2 and 4.2.2** (an app that is a thin client of a website, or "a collection of links") **and the use of other companies' names, logos and album covers** in the app and, above all, in the listing.

## 1. Accounts

| | App Store | Google Play |
|---|---|---|
| Fee | 99 USD per membership year [A13] | 25 USD once [G12] |
| Who can enrol | Legal age of majority; two-factor authentication on the Apple Account [A13] | At least 18 [G12] |
| Identity | Legal name, email, phone, address (no P.O. box) confirmed at enrolment [A13] | Legal name and address from a Google payments profile, verified; contact email and phone verified by one-time password [G5] |
| Extra step for a new personal account | None | Verify access to a physical, non-rooted Android device running Android 10 or later, through the Play Console mobile app [G13]; and the closed test in section 5 |
| Shown publicly for an individual or personal account | The enrolled person's legal name, as the seller name [A13] | Developer name (free choice), legal name, country, developer email [G5] |
| Shown publicly for an organisation | The organisation's name | Legal name, D-U-N-S number, legal address, developer email and phone [G5] |

Section 4 adds what the trader declaration publishes on top.

## 2. Listing assets and text

### App Store

**Icon.** Not uploaded to the listing: it comes from the build. 1024 x 1024 px, square with no rounded corners (the system applies the mask), as a layered Icon Composer file or a flat bitmap such as PNG. Appearance variants: default, dark, clear light, clear dark, tinted light, tinted dark [A14].

**Screenshots** [A1]. 1 to 10 per device size, `.jpeg`, `.jpg` or `.png`, no alpha channel or transparency. One size per device family is enough: App Store Connect scales it down for the smaller sizes.

| Device class | Accepted sizes, portrait (landscape is the same numbers swapped) | Needed? |
|---|---|---|
| iPhone with Dynamic Island, large display | 1320 x 2868, 1290 x 2796, 1260 x 2736 | See the note below |
| iPhone with Face ID, large display | 1284 x 2778, 1242 x 2688 | "Required if app runs on iPhone and screenshots for iPhone with Dynamic Island (large display) aren't provided" |
| iPhone with Dynamic Island, medium display | 1206 x 2622, 1179 x 2556 | "At least one screenshot" is required, says the page's summary |
| iPhone with Face ID, medium display | 1170 x 2532, 1125 x 2436, 1080 x 2340 | No: scaled from another size |
| iPhone with Home Button | 1242 x 2208; 750 x 1334; 640 x 1136; 640 x 960 | No: scaled |
| iPhone Duo | 1398 x 2034 (outer display), 2007 x 2853 (inner display) | Not yet: "Starting in April 2027, screenshots will be required for any app using the iOS 27.1 SDK or later" |
| iPad 13" | 2064 x 2752, 2048 x 2732 | Only "if your app supports iPadOS" |
| iPad 12.9", 11", 10.5", 9.7" | 2048 x 2732; 1668 x 2420, 1668 x 2388, 1640 x 2360, 1512 x 2316, 1488 x 2266; 1668 x 2224; 1536 x 2048 | No: scaled from 13" |

Note: the page contradicts itself on which iPhone size is the required one. Its summary names the medium Dynamic Island display; its table marks the large Face ID display as required when no large Dynamic Island set is given. Supplying one large set (1320 x 2868) and one medium set (1206 x 2622) satisfies both statements.

The map puts tablet layouts out of scope. An iPhone-only app needs no iPad screenshots, but guideline 2.4.1 says "iPhone apps should run on iPad whenever possible", and screenshots "should show the app in use, and not merely the title art, login page, or splash screen" (2.3.3) [A9].

**App preview video** [A2]. Optional. Up to 3 per device size and language, 15 to 30 seconds, at most 500 MB, at most 30 frames a second, H.264 (`.mov`, `.m4v`, `.mp4`) or ProRes 422 HQ (`.mov`). Resolution 886 x 1920 for every current iPhone class, 1200 x 1600 for iPad.

**Text fields** [A3] [A4].

| Field | Limit | Required |
|---|---|---|
| Name | 2 to 30 characters | Yes |
| Subtitle | 30 characters | No |
| Promotional text | 170 characters | No |
| Description | 4000 characters, plain text | Yes |
| Keywords | 100 bytes in total, each keyword longer than two characters; "Names of other apps or companies aren't allowed" | Yes |
| What's New | 4000 characters | From the second version on |
| Support URL | A full URL that "must lead to actual contact information (legal address, email address, telephone number), as may be required by local law" | Yes |
| Marketing URL | A full URL | No |
| Privacy Policy URL | A full URL | Yes |
| Copyright | Year and owner's name; the © is added automatically | Yes |
| App Review contact | Name, email, phone number in international format | Yes |
| App Review notes | 4000 bytes | No, but see section 6 |
| Custom licence agreement (EULA) | Free text | No: Apple's standard EULA applies without one |

Also set once per app: bundle ID (fixed after the first build upload), SKU, primary language, primary category (a secondary one is optional), the Content Rights declaration, pricing and availability.

### Google Play

**Graphics** [G1] [G2].

| Asset | Specification | Required |
|---|---|---|
| App icon | 512 x 512 px, 32-bit PNG with alpha, sRGB, at most 1024 KB, full square with no shadow: Play masks it with a corner radius of 30% | Yes |
| Feature graphic | 1024 x 500 px, JPEG or 24-bit PNG without alpha | Yes |
| Phone screenshots | 2 to 8. JPEG or 24-bit PNG without alpha, at most 8 MB each, each side 320 to 3840 px, the long side at most 2.3 times the short side. 9:16 portrait or 16:9 landscape | Yes: at least 2 screenshots across all device types |
| Screenshots for recommendation slots | At least 4 at 1080 px or more: 1080 x 1920 portrait or 1920 x 1080 landscape | No, but needed to appear in Play's large-format recommendations |
| Tablet and Chromebook screenshots | Up to 8, a minimum of 4 if given, sides 1080 to 7680 px, 16:9 or 9:16 | No |
| Preview video | A YouTube URL of a single video (no playlist, no time code): public or unlisted, ads off, not age-restricted, embeddable. Only the first 30 seconds autoplay | No |

A raw screenshot from a tall phone can break the 2.3 rule: 1080 x 2520 is a ratio of 2.33.

**Text fields** [G3].

| Field | Limit | Required |
|---|---|---|
| App name | 30 characters | Yes |
| Short description | 80 characters | Yes |
| Full description | 4000 characters | Yes |
| Contact email | | Yes |
| Contact phone, website | | No |
| Category and tags | One category | Yes |

Chosen when the app is created: default language, app or game, free or paid. A free app must stay free: "Products that were initially offered free of charge to users will remain free of charge" (Developer Distribution Agreement 3.7) [G14].

## 3. Declarations

### What the apps would send, taken from the privacy page

From `src/ui/privacy.ts` (last updated 27 November 2026), assuming the apps call the same server and do what the website does:

| Flow | What happens to it |
|---|---|
| A pasted or shared song link | Sent to boppin's server and kept in the bop without sharing codes, tied to no person |
| Typed song-search words | Sent to boppin's server and on to Deezer; neither kept nor logged (the log line holds only their length) |
| Request logs at the host | IP address, browser and approximate location, kept 3 days; a log line naming the bop a paste made sits beside that request's log |
| Country | Read from the connection to order the music apps, not stored |
| Cover art | Loaded by the device straight from the music app's image host, which sees the device's IP address |
| Saved app | On the website a cookie. In an app it would stay on the device |
| Ads, analytics, trackers, third-party SDKs | None |

### App Store: App Privacy labels

The rules [A5] [A6]:

- Responses are per app, cover every platform, are published on the product page, and are required to distribute on the App Store. A privacy policy URL is required; a privacy choices URL is optional.
- "Collect" means "transmitting data off the device in a way that allows you and/or your third-party partners to access it for a period longer than what is necessary to service the transmitted request in real time".
- Not collected: "if an authentication token or IP address is sent on a server call and not retained, or if data is sent to your servers then immediately discarded after servicing the request". Data processed only on the device is not collected either.
- On stored IP addresses: "Declare the relevant data types based on how you use IP address, such as precise location, coarse location, device ID, or diagnostics."
- "Linked": data is linked to the user's identity unless it is de-identified before collection, and "Personal Data", as privacy laws define it, is "considered linked to the user".
- "Tracking" means linking app data with third-party data for advertising, or sharing it with a data broker.
- "You are not responsible for disclosing data collected by Apple."

**Reading** for boppin:

| Flow | Label |
|---|---|
| Typed words | Not collected: discarded once the request is answered |
| Country | Not collected: not stored |
| Saved app | Not collected: stays on the device |
| Request logs, 3 days, with IP address | Collected. Closest type: Diagnostics > Other Diagnostic Data, purpose App Functionality (which Apple defines to include "prevent fraud, implement security measures, ensure server up-time") |
| Pasted link, kept in the bop | Arguable. Stricter: User Content > Other User Content, purpose App Functionality, not linked. Looser: not user data at all, since what is kept is a song's public address |
| Tracking | None |

So "Data Not Collected" is hard to defend while the privacy page itself describes three days of request logs with IP addresses. The answers that match that page are Other Diagnostic Data, and possibly Other User Content, both for App Functionality and not used for tracking. Whether the log counts as "linked" depends on the last rule quoted above: the privacy page treats the logged IP address as personal data. The label must agree with the privacy page, because guideline 2.3 counts "privacy information" as metadata that must be accurate [A9].

Adding a crash-report or analytics SDK later adds Crash Data, Performance Data or Product Interaction to the label, and that SDK's own collection counts as the app's.

### App Store: privacy manifest

A build that uses a "required reason API" must declare an approved reason in a bundled `PrivacyInfo.xcprivacy` file, or the upload is not accepted (in force since 1 May 2024) [A15] [A12]. The five categories are user defaults, file timestamps, system boot time, disk space and active keyboards. `UserDefaults`, the usual home for a setting such as the Saved app, is the one boppin is likely to touch.

### Google Play: Data safety form

The rules [G4]:

- Every app on a closed, open or production track must complete the form: "Even developers with apps that do not collect any user data must complete this form and provide a link to their privacy policy." Only apps that are on the internal testing track alone are exempt.
- "Collect" means "transmitting data from your app off a user's device": broader than Apple's.
- Ephemeral processing (data "only stored in memory and retained for no longer than necessary to service the specific request in real-time") must still be entered in the form, but is not shown on the listing.
- "Sharing" is a transfer to a third party. Not sharing: a transfer to a service provider that processes on the developer's behalf, a transfer the user started and reasonably expects, and data "fully anonymized so that it can no longer be associated with an individual user".
- Location inferred from an IP address is "Approximate location".
- The form also asks whether data is encrypted in transit and whether the app gives users a way to request deletion of their data.

**Reading** for boppin:

| Flow | Entry |
|---|---|
| Pasted link | Collected, not ephemeral. App activity > Other user-generated content (or In-app search history). Purpose: App functionality |
| Typed words | Collected, ephemeral. App activity > In-app search history. The hand-over to Deezer carries nothing about the person, which fits the anonymised-data exception to sharing |
| Country | Collected, ephemeral. Location > Approximate location |
| Request logs with IP address | Collected, not ephemeral. Closest types: App info and performance > Diagnostics, or Device or other IDs. Purposes: App functionality; Fraud prevention, security, and compliance |
| The host | A service provider: not sharing |
| Encrypted in transit | Yes |
| Deletion request | The honest answer depends on the privacy page gaining a contact point (below) |

### Privacy policy

| | App Store [A9] [A6] | Google Play [G6] [G7] |
|---|---|---|
| Where | A URL in App Store Connect, and a link "within the app in an easily accessible manner" (guideline 5.1.1(i)) | A URL in Play Console, and "a privacy policy link or text within the app itself" |
| Must say | What data is collected, how, and every use; that third parties receiving data protect it equally; retention and deletion; how to revoke consent or request deletion | "Developer information and a privacy point of contact or a mechanism to submit inquiries"; the data accessed, collected, used and shared, and with whom; secure data handling; retention and deletion |
| Form | | Labelled as a privacy policy; names the app or the entity on the listing; an active, public, non-geofenced URL; an ordinary web page, not a PDF |
| Needed with no data collected | Yes | Yes |

What `https://boppin.de/privacy` has today (fetched 2026-11-30):

- **Has**: the name boppin, each kind of data with its purpose and retention, the recipients, the YouTube API terms.
- **Lacks**: any contact point or way to send an inquiry, any developer details, and a way to ask for deletion. Its title is "Privacy and terms".
- **Describes the website**: a cookie, a browser, "the box". The apps' share entry and on-device Saved app are not covered.
- **Reachability**: a request with a browser's user agent got HTTP 200; a request without one, from a data-centre address, got HTTP 403 and a bot challenge. Play requires the URL to be reachable worldwide without restriction, so confirm that Play Console accepts it.

Apple also requires contact details outside the privacy page: the Support URL must show them (section 2), and "your app and its Support URL" must "include an easy way to contact you" (guideline 1.5) [A9]. boppin.de has no support or contact page today: its landing page links only to itself and to `/privacy`.

### Age rating

**App Store** [A7] [A8] [A12]. An age rating is required; an unrated app cannot be published. It comes from a questionnaire in App Store Connect. The ratings are 4+, 9+, 13+, 16+ and 18+, with separate regional ratings worked out from the same answers. Answers for the updated questionnaire have been mandatory since 31 January 2026. boppin has none of the listed content. Its one sensitive answer is the capability "Unrestricted Web Access" ("Users can navigate to any webpage within the app or freely browse the web. May include: embedded browser functionality"), which alone lifts the rating to 16+. Opening music-app links in the music app or the system browser, not in a browser view inside the app, keeps that answer "no" and the rating at 4+.

**Google Play** [G8] [G9] [G7]. Two separate declarations:

- **Content rating**: a questionnaire answered in Play Console, rated by several authorities at once (the IARC system). "Unrated apps may be removed from Google Play."
- **Target audience and content**: choose the age groups from 5 and under, 6-8, 9-12, 13-15, 16-17, 18 and over. Any group that includes children brings Play's Families policy with it, and 13-15 "may be considered to include children in some locales".

Play Console's App content page also asks whether the app contains ads (no) and for sign-in details for reviewers (none: no login).

### Export compliance for plain HTTPS

**App Store** [A10] [A11] [A16]. Uploading to App Store Connect is a US export whatever the developer's country. Set `ITSAppUsesNonExemptEncryption` to `NO` in the app's `Info.plist` when it "only uses forms of encryption that are exempt": "Typically, the use of encryption that's built into the operating system—for example, when your app makes HTTPS connections using URLSession—is exempt from export documentation upload requirements". With the key set, App Store Connect stops asking at each submission. For "encryption limited to that within the Apple operating system" the table says "No documentation required in App Store Connect", and the French declaration applies only to encryption the operating system does not provide. Apple adds that an app using exempt encryption "might alternatively be required to submit a year-end self-classification report to the U.S. government" and leaves that judgement to the developer. The US rule of 29 March 2021 removed that report for most mass-market products that use standard cryptography [L8].

**Google Play** [G10] [G14]. No questionnaire. Creating an app requires acknowledging US export laws, and the Developer Distribution Agreement (4.6) requires following them. Google notes that an app "may call up crypto functionality in another program" and still fall under those laws, and that being open source does not exempt it.

## 4. EU trader status

Neither store decides whether a developer is a trader, and this note does not either. Both quote the same definition: a trader is someone acting "for purposes relating to" their "trade, business, craft or profession". Both point to the European Commission's guidance for the test: revenue from the app, promoting products or services, being registered for VAT, running the work as a business. Both name a hobby with no commercial intent as the usual non-trader case [A17] [G11].

| | App Store [A17] [A12] | Google Play [G11] [G5] |
|---|---|---|
| Legal basis | Digital Services Act, Articles 30 and 31 | EEA and UK consumer law; Play becomes an "online marketplace" in the EEA and UK on 1 March 2027 |
| Who must declare | Every developer, "even if you don't distribute apps in the EU" | Every active account, "regardless of where apps are targeted or distributed" |
| When | Asked at the next new-app submission. Without a status an app is removed from the App Store in the EU (since 17 February 2025) | New accounts: at creation. Existing accounts: by 1 February 2027; missing it "may trigger enforcement including app update blocks and removal from the Play Store globally" |
| Where | Business > Agreements > Compliance for the account; then per app under App Compliance > Digital Services Act | Manage account > Account details > About you; a trader then confirms it per app under App content |
| Non-trader declares | "This is not a trader account." No contact details asked | Non-trader. An account that distributes nothing in the EEA or UK may declare this too |
| Shown for a non-trader | No trader contact details. EU buyers "will be informed that consumer rights stemming from applicable consumer protection laws won't apply to contracts between you and them" | The status itself, in the EEA and UK, with the same notice about consumer rights. Legal name, country and developer email are shown for a personal account whatever the status |
| Trader provides | Individuals: an address or P.O. box, a phone number, an email. Organisations: phone and email, the address comes from the D-U-N-S record. Email and phone are confirmed by code; a document proving name and address is uploaded; payment account details; a certification to offer only products that comply with EU law | A self-certification to offer only compliant products; a link to each app's terms of service; for a personal account, a contact phone number |
| Shown for a trader | Address or P.O. box, phone number and email, on the product page in the 27 EU countries | From 1 March 2027, to users everywhere: contact details (for a personal account a phone number and the address), the D-U-N-S number if there is one, and the terms-of-service link. In the EEA and UK also: the developer's name in "Offered by", and the self-certification |
| Change later | Yes, per account and per app | Yes, at any time |
| A false non-trader declaration | Apple "can't determine whether you're a trader": the assessment is the developer's | "May result in global removal"; Play may ask for confirmation if it detects trader-like activity |

Independently of trader status, Apple's Support URL must lead to contact information "as may be required by local law" [A3].

## 5. Google Play's closed-test rule

From Play Console Help [G15] [G16] [G4]:

- **Who**: "personal developer accounts created after November 13, 2023". The article names no other kind of account, so organisation accounts and older personal accounts fall outside it. Until the rule is met, Production, Open testing and Pre-registration stay disabled.
- **What**: a closed test with "a minimum of 12 testers who have been opted in continuously for at least 14 days". A tester who leaves and rejoins starts their 14 days again.
- **Before the test can start**: "Complete app setup", meaning the store listing, the App content declarations and the Data safety form. An internal test needs none of that and counts for nothing here.
- **Then**: "Apply for production" on the Dashboard, with written answers in three parts. About the closed test: how easy testers were to recruit, whether they used every feature, a summary of their feedback and how it was collected. About the app: its target audience, its value to users, expected installs in the first year. About readiness: what changed because of the test, and how the app was judged ready.
- **Review**: "usually takes seven days or less, but can occasionally take longer". The account owner gets an email. Approval unlocks Production and Open testing. If refused, "you may need to continue running your closed test"; the reasons named are fewer than 12 opted-in testers and too little tester engagement.

So for an account under the rule, the earliest public Android release is at best about three weeks after the first closed-test build (14 days, then the review), and everything in the Google checklist below except production access must be done before the 14 days begin.

## 6. Review risks for this app

### Minimum functionality

Apple [A9]:

- 4.2: "Your app should include features, content, and UI that elevate it beyond a repackaged website. If your app is not particularly useful, unique, or 'app-like,' it doesn't belong on the App Store."
- 4.2.2: "Other than catalogs, apps shouldn't primarily be marketing materials, advertisements, web clippings, content aggregators, or a collection of links."
- 4.2.3(i): "Your app should work on its own without requiring installation of another app to function."
- 4.4: apps containing extensions "should include some functionality, such as help screens and settings interfaces where possible", and should "clearly and accurately disclose what extensions are made available in the app's marketing text".

How boppin meets them: the map already rules out a web-view shell. What the browser cannot do is the share entry, so the listing and the App Review notes should lead with it and name it as an extension. The app itself needs real screens (paste box, song search, the bop's view, the Saved app setting), not only the extension. A bop's view is close to "a collection of links" in the literal sense of 4.2.2; the answer to give is that the links are the result of a conversion the user asked for. A bop must be usable with no music app installed, by falling back to the web link.

Google [G17] [G18]: apps need "the basic degree of adequate utility as mobile apps"; "apps that are static without app-specific functionalities" and apps whose "primary purpose is to drive affiliate traffic to a website or provide a webview of a website without permission" are not allowed. boppin's links carry no affiliate codes and the apps are native, so the risk here is low.

### Other music apps' names, icons and cover art

Apple [A9] [A3]:

- 4.1(c): "You cannot use another developer's icon, brand, or product name in your app's icon or name, without approval from the developer."
- 2.3.7: do not "pack any of your metadata with trademarked terms, popular app names"; subtitles "should not include inappropriate content, reference other apps".
- Keywords: "Names of other apps or companies aren't allowed."
- 5.2.1: "Don't use protected third-party material such as trademarks, copyrighted works, or patented ideas in your app without permission".
- 5.2.2: if the app "uses, accesses, monetizes access to, or displays content from a third-party service, ensure that you are specifically permitted to do so under the service's terms of use. Authorization must be provided upon request."
- 2.3.10: no "names, icons, or imagery of other mobile platforms or alternative app marketplaces" in the app or its metadata. Music apps are not mobile platforms, but "Android" and "Google Play" are.
- Content Rights declaration: an app that shows third-party content "must have all the necessary rights to that content or be otherwise permitted to use it".

Google [G19] [G20] [G21]:

- Intellectual property: "Don't use another party's trademarks, such as logos or brand names without permission and/or in a way that could confuse users." With written permission, "contact the Google Play team in advance of your submission".
- The same policy lists "Cover art for music albums" among common copyright violations.
- Impersonation: no "app icons, descriptions, titles, or in-app elements that could mislead users about your app's relationship to someone else".
- Metadata: no "Data comparison of apps or brands", no "Word blocks and vertical/horizontal word lists".

What that means for boppin:

- **Name and icon**: "boppin" and its own mark, with no music app's name or logo. That is the hard rule on both stores.
- **Apple subtitle and keywords**: no music app's name. Use generic words: music link, song link, share music.
- **Descriptions**: naming the music apps in a sentence to say what boppin works with is not banned outright by either store, but 5.2.1 and Play's trademark rule still apply, and a bare list of eleven names reads as the word list Play forbids. State no affiliation.
- **Screenshots, feature graphic, video**: the riskiest place. A bop's view shows a real album cover and a row of other companies' logos. Play names album covers as a violation; Apple asks for the rights. Listing images with made-up cover art avoid the first problem; whether to show the real logos there is a decision.
- **In the app**: `src/ui/app-icons.ts` draws the marks from Simple Icons with paths rounded, and recolours some (TIDAL in the page's ink, darker shades on white). Each brand owner's guidelines forbid altering its mark and set their own conditions: Spotify ("The logo should not be misinterpreted, modified, or added to"; icon no smaller than 21 px; an app name must not include "Spotify") [B1]; Apple Music (always the full name "Apple Music", only artwork Apple supplies, the icon may sit "alongside other social media icons") [B2]; YouTube ("You may only use the logos shown above"; a logo must link to YouTube content) [B3]. A reviewer can ask for authorisation under 5.2.2, and the repo records none.
- **Cover art in the app**: loaded from the music apps' image hosts. 5.2.2 asks that each service's terms permit it.

### Linking out

Neither store restricts a free app from linking to other apps or sites. Apple's link rules (3.1.1, 3.1.3) concern steering users to purchases outside in-app purchase; boppin sells nothing and unlocks nothing. Three side effects to design around:

- An in-app browser that can reach any page sets Apple's "Unrestricted Web Access" and a 16+ rating (section 3).
- Some bop links lead to pages that sell music (Bandcamp, Qobuz's store search). They are ordinary links to a song, not offers for content used in boppin, so the purchase-link rule should not reach them, but a reviewer may ask.
- Guideline 2.5.9: apps "should not block links out to other apps" [A9].

## 7. The licence

**The finding: no conflict for the owner, a real one for everybody else.**

Why the owner is free:

- A licence binds those who receive it, not the one who gives it. The FSF's GPL FAQ: "the GPL is a license from the developer for others to use, distribute and change the program. The developer itself is not bound by it, so no matter what the developer does, this is not a 'violation' of the GPL." And: "If you are the copyright holder for the code, you can release it under various different non-exclusive licenses at various times." [L1]
- So the owner does not hand the app to Apple or Google under the AGPL. They grant each store its rights directly, as copyright holder, through the store's own agreement, and the AGPL goes on covering the public source.

Where the known conflict comes from:

- The FSF's 2010 analysis of GNU Go on the App Store: Apple's terms put "Usage Rules" on every app, whatever its own licence, and GPLv2 section 6 forbids "further restrictions" on recipients. The FSF says the analysis "would apply to all versions of the GNU GPL and AGPL" [L2] [L3]. AGPL-3.0 has the same clause in section 10: "You may not impose any further restrictions on the exercise of the rights granted or affirmed under this License." [L4]
- Apple's terms still work that way. The standard end-user licence grants "a nontransferable license to use the Licensed Application on any Apple-branded products that you own or control and as permitted by the Usage Rules", and a developer's own EULA "must include and may not be inconsistent with" those minimum terms (Schedule 1, 3.2 and Exhibit B) [S1] [S2] [S3].
- In both cases the complainant held copyright in code that someone else had put on the store. GNU Go was the FSF's code, ported by others. VLC for iOS was published by a third party; one VLC copyright holder sent Apple a notice in October 2010 and Apple removed the app in January 2011. VideoLAN then relicensed the VLC engine to the LGPL, which needed every contributor's agreement because "the authors keep their copyright" [L5] [L6].

What Apple's agreement says about open source (Apple Developer Program License Agreement, version dated 29 October 2026) [S1]:

- 3.3.4(A)(v): "If Your Application ... includes any FOSS, You agree to comply with all applicable FOSS licensing terms. You also agree not to use any FOSS in the development of Your Application ... in such a way that would cause the non-FOSS portions of the Apple Software to be subject to any FOSS licensing terms or obligations."
- 3.1: the developer warrants that they "own or control the necessary rights in order to appoint Apple ... as Your worldwide agent for the delivery of Your Licensed Applications".

A sole copyright holder meets both for their own code. Signal's iOS app is a live example of the same arrangement: its repository states "Licensed under the GNU AGPLv3" with a single copyright line, and its publisher distributes it on the App Store [L7].

What Google's agreement says (Developer Distribution Agreement, effective 15 September 2025) [G14]: it has no open-source clause. The developer authorises Google "on a non-exclusive, worldwide, and royalty-free basis" to reproduce and distribute (5.1) and grants each user "a nonexclusive, worldwide, and perpetual license to perform, ... display ..., and use the Product" (5.3). A developer's own EULA is allowed and loses to the agreement where the two conflict. It sets no usage rules of Apple's kind and puts no limit on what a user does with the source.

The conditions that keep this true:

1. **One copyright holder.** A merged outside contribution that is licensed AGPL-only makes its author a second holder, and the owner then distributes that code on the App Store as a licensee, bound by section 10: the VLC position. Staying clear needs either no outside contributions to the app code, or a contributor agreement, or an added permission under AGPL section 7 that allows store distribution.
2. **No third-party copyleft code in the apps.** A GPL or AGPL dependency binds the owner as its licensee, and 3.3.4(A)(v) makes that a breach of Apple's agreement too. GPL and AGPL dependencies are out for the iOS app; any other copyleft licence (LGPL, MPL) needs its own check before it goes in.
3. **Nobody else can publish boppin's app on the App Store.** A fork's author is a licensee and cannot accept Apple's terms for the owner's code. That is the AGPL working as intended, not a defect.

Two side notes:

- A copy installed from the App Store reaches the user under Apple's standard EULA, or the owner's own if they supply one; the same source is available to them under the AGPL from the repository. Apple's standard EULA even allows what "the licensing terms governing use of any open-sourced components" permit [S3]. Linking the source from the app and the listing costs nothing, though the licence does not oblige its own holder to.
- AGPL section 13, the duty to offer source to users of a network service, falls on people who run modified versions of the server. It does not touch the store question.

## 8. Build requirements the release pipeline must meet

| | App Store | Google Play |
|---|---|---|
| Toolchain | Built "with Xcode 26 or later using an SDK for iOS 26" (since 28 April 2026); must target iOS 13 or later (since 9 September 2026) [A12] | New apps "must target Android 16 (API level 36) or higher" (since 31 August 2026) [G22] |
| Format and signing | Uploaded build, signed by Apple on distribution | Android App Bundle, required for new apps since August 2021; creating the app means accepting the Play App Signing terms [G23] [G3] |
| In the build | Icon; `ITSAppUsesNonExemptEncryption`; privacy manifest; a link to the privacy policy; a way to contact the developer | A link to the privacy policy |
| Coming | iPhone Duo screenshots from April 2027 for apps on the iOS 27.1 SDK [A1]. Accessibility Nutrition Labels are voluntary now and will become required for submissions; the part of the page read gives no date [A18] | The trader changes of 1 March 2027 (section 4) |

## 9. Checklists before first submission

### App Store

Account:

- [ ] Apple Developer Program membership active (99 USD a year), agreement accepted
- [ ] Trader status declared for the account; if trader, the address, phone number and email verified and the document uploaded

Must exist:

- [ ] A build made with Xcode 26 or later and the iOS 26 SDK, containing the 1024 x 1024 px icon, `ITSAppUsesNonExemptEncryption`, a privacy manifest if a required-reason API is used, a link to the privacy policy and a way to contact the developer
- [ ] Screenshots: 1 to 10 at 1320 x 2868 and at 1206 x 2622; iPad 13" ones only if the app supports iPadOS
- [ ] Name (2 to 30 characters), description (up to 4000), keywords (up to 100 bytes, no other apps' names), copyright line
- [ ] A support URL whose page shows contact information
- [ ] A privacy policy URL whose page covers the apps and says how to reach the developer
- [ ] Optional: subtitle (30), promotional text (170), marketing URL, up to 3 preview videos of 15 to 30 seconds, a custom EULA

Must be declared:

- [ ] Bundle ID, SKU, primary language, primary category
- [ ] Price (free) and the countries of availability
- [ ] Content Rights (the app shows third-party content: cover art, names, logos)
- [ ] Age rating questionnaire
- [ ] App Privacy answers, published
- [ ] Export compliance, through the `Info.plist` key or the questions at submission
- [ ] App Review contact (name, email, phone) and review notes that explain the share entry and that no login exists
- [ ] Trader status for this app, if it differs from the account's

### Google Play

Account:

- [ ] Developer account registered (25 USD once), identity verified, contact email and phone verified
- [ ] New personal account: Android device verified
- [ ] Trader status declared

Must exist:

- [ ] An Android App Bundle targeting API level 36 or higher, with a link to the privacy policy inside the app
- [ ] Icon 512 x 512 px PNG; feature graphic 1024 x 500 px
- [ ] 2 to 8 phone screenshots (4 or more at 1080 x 1920 for recommendation slots)
- [ ] App name (30 characters), short description (80), full description (4000)
- [ ] A contact email for the listing
- [ ] A privacy policy URL meeting Play's content rules
- [ ] Optional: a preview video on YouTube, tablet screenshots, contact phone and website

Must be declared:

- [ ] At creation: default language, app (not game), free; the Developer Program Policies, US export laws and Play App Signing terms accepted
- [ ] Category and tags
- [ ] App content: privacy policy, ads (none), sign-in details (none), target audience, content rating questionnaire, Data safety form
- [ ] The countries of availability
- [ ] Trader status for the app, if trader, with a terms-of-service link

Only for a personal account created after 13 November 2023, after everything above:

- [ ] A closed test with at least 12 testers opted in for 14 days in a row
- [ ] The production-access application, and its approval

## 10. Where the ticket's premise needs correcting

- **"boppin.de has `/privacy`"**: it has, but the page does not yet satisfy either store (section 3), and Apple wants a support page with contact details as well.
- **"What each store asks under the Digital Services Act"**: on Google Play the declaration is no longer an EU matter. It is a worldwide account requirement, covers the UK too, has a deadline of 1 February 2027 for existing accounts, and what Play shows changes on 1 March 2027.
- **"Screenshots per device class"**: neither store wants a set per class any more. Apple needs one iPhone set (two to be safe) and scales the rest; Google needs two phone screenshots.
- **The closed-test rule** does not only delay production: it needs the complete listing and all declarations first, so the Android listing has to be finished about three weeks before the Android release.

## 11. Questions this leaves for later decisions

1. **Trader or non-trader**, on each store. Only the owner can assess it, and it decides which contact details become public.
2. **Which privacy answers to give**: the stricter or the looser reading of the pasted link and the request logs (section 3). It also settles the map's open item on crash reports and analytics, since any such SDK changes the label and the form.
3. **Privacy and support pages**: what contact point they show, and whether the apps get their own section or their own page.
4. **Brand use**: whether the listing images show real music-app logos and real cover art, whether the in-app marks should be the owners' unmodified artwork, and under which terms boppin shows each music app's cover art and song details.
5. **Contribution policy for the app code**: no outside contributions, a contributor agreement, or an AGPL section 7 permission for store distribution. Without one of them the App Store listing depends on never merging an outside patch.
6. **Dependency licences** for both apps: no GPL or AGPL code from anyone else, and a check on any other copyleft licence.
7. **iPad**: iPhone-only (no iPad screenshots, but Apple prefers iPhone apps that run on iPad) or universal.
8. **Android timing**: who the 12 testers are and when the closed test starts, if the account falls under the rule.
9. **Target audience on Play**: which age groups to select, given that 13-15 can count as children in some places.

## Sources

All read 2026-11-30.

Apple:

- [A1] Screenshot specifications, App Store Connect Help: <https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications/>
- [A2] App preview specifications: <https://developer.apple.com/help/app-store-connect/reference/app-preview-specifications/>
- [A3] Platform version information: <https://developer.apple.com/help/app-store-connect/reference/platform-version-information/>
- [A4] App information: <https://developer.apple.com/help/app-store-connect/reference/app-information/>
- [A5] App privacy details on the App Store: <https://developer.apple.com/app-store/app-privacy-details/>
- [A6] Manage app privacy: <https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/>
- [A7] Age ratings values and definitions: <https://developer.apple.com/help/app-store-connect/reference/age-ratings-values-and-definitions/>
- [A8] Set an app age rating: <https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/>
- [A9] App Review Guidelines, last updated 16 October 2026: <https://developer.apple.com/app-store/review/guidelines/>
- [A10] Complying with Encryption Export Regulations: <https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations>
- [A11] Export compliance documentation for encryption: <https://developer.apple.com/help/app-store-connect/reference/export-compliance-documentation-for-encryption/>
- [A12] Upcoming requirements: <https://developer.apple.com/news/upcoming-requirements/>
- [A13] Enrollment, Apple Developer Program: <https://developer.apple.com/programs/enroll/>
- [A14] App icons, Human Interface Guidelines: <https://developer.apple.com/design/human-interface-guidelines/app-icons>
- [A15] Privacy manifest files: <https://developer.apple.com/documentation/bundleresources/privacy-manifest-files>, and the API categories under `NSPrivacyAccessedAPIType`: <https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacyaccessedapitypes/nsprivacyaccessedapitype>
- [A16] Overview of export compliance: <https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/>
- [A17] Manage European Union Digital Services Act trader requirements: <https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/>
- [A18] Overview of Accessibility Nutrition Labels: <https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels/>

Google:

- [G1] Add preview assets to showcase your app: <https://support.google.com/googleplay/android-developer/answer/9866151>
- [G2] Google Play icon design specifications: <https://developer.android.com/distribute/google-play/resources/icon-design-specifications>
- [G3] Create and set up your app: <https://support.google.com/googleplay/android-developer/answer/9859152>
- [G4] Provide information for Google Play's Data safety section: <https://support.google.com/googleplay/android-developer/answer/10787469>
- [G5] Required information to create a Play Console developer account: <https://support.google.com/googleplay/android-developer/answer/13628312>
- [G6] User Data policy: <https://support.google.com/googleplay/android-developer/answer/10144311>
- [G7] Prepare your app for review: <https://support.google.com/googleplay/android-developer/answer/9859455>
- [G8] Content ratings: <https://support.google.com/googleplay/android-developer/answer/9859655>
- [G9] Target audience and app content: <https://support.google.com/googleplay/android-developer/answer/9867159>
- [G10] Export compliance: <https://support.google.com/googleplay/android-developer/answer/113770>
- [G11] Trader status declaration: <https://support.google.com/googleplay/android-developer/answer/17594752>
- [G12] Get started with Play Console: <https://support.google.com/googleplay/android-developer/answer/6112435>
- [G13] Device verification requirements for new developer accounts: <https://support.google.com/googleplay/android-developer/answer/14316361>
- [G14] Google Play Developer Distribution Agreement, effective 15 September 2025: <https://play.google/developer-distribution-agreement.html>
- [G15] App testing requirements for new personal developer accounts: <https://support.google.com/googleplay/android-developer/answer/14151465>
- [G16] Set up your app on the app dashboard: <https://support.google.com/googleplay/android-developer/answer/9859454>
- [G17] Functionality, Content, and User Experience policy: <https://support.google.com/googleplay/android-developer/answer/9898783>
- [G18] Spam policy: <https://support.google.com/googleplay/android-developer/answer/9899034>
- [G19] Intellectual Property policy: <https://support.google.com/googleplay/android-developer/answer/9888072>
- [G20] Impersonation policy: <https://support.google.com/googleplay/android-developer/answer/9888374>
- [G21] Metadata policy: <https://support.google.com/googleplay/android-developer/answer/9898842>
- [G22] Target API level requirements for Google Play apps: <https://support.google.com/googleplay/android-developer/answer/11926878>
- [G23] About Android App Bundles: <https://developer.android.com/guide/app-bundle>

Store agreements and end-user terms:

- [S1] Apple Developer Program License Agreement, dated 29 October 2026: <https://developer.apple.com/support/terms/apple-developer-program-license-agreement/>
- [S2] Apple Media Services Terms and Conditions, last updated 14 September 2026: <https://www.apple.com/legal/internet-services/itunes/us/terms.html>
- [S3] Licensed Application End User License Agreement: <https://www.apple.com/legal/internet-services/itunes/dev/stdeula/>

Licence:

- [L1] FSF, Frequently Asked Questions about the GNU Licenses, "Is the developer of a GPL-covered program bound by the GPL?" and "I would like to release a program I wrote under the GNU GPL, but I would like to use the same code in nonfree programs": <https://www.gnu.org/licenses/gpl-faq.html#DeveloperViolate>
- [L2] FSF, "More about the App Store GPL Enforcement", 26 May 2010: <https://www.fsf.org/blogs/licensing/more-about-the-app-store-gpl-enforcement>
- [L3] FSF, "GPL Enforcement in Apple's App Store", 25 May 2010: <https://www.fsf.org/news/2010-05-app-store-compliance>
- [L4] GNU Affero General Public License, version 3: <https://www.gnu.org/licenses/agpl-3.0.txt>
- [L5] Rémi Denis-Courmont, "Apple AppStore infringing VLC media player license", vlc-devel, 26 October 2010: <https://mailman.videolan.org/pipermail/vlc-devel/2010-October/076868.html>. The removal date of January 2011 comes from press reports of the time, not from a primary source.
- [L6] VideoLAN, "VLC engine relicensed to LGPL", 21 December 2011: <https://www.videolan.org/press/lgpl-libvlc.html>
- [L7] Signal-iOS repository, licence section: <https://github.com/signalapp/Signal-iOS>
- [L8] US Bureau of Industry and Security, final rule of 29 March 2021, 86 FR 16482: <https://www.govinfo.gov/content/pkg/FR-2021-03-29/html/2021-05481.htm>

Brand guidelines:

- [B1] Spotify, Design and Branding Guidelines: <https://developer.spotify.com/documentation/design>
- [B2] Apple Music Identity Guidelines: <https://marketing.services.apple/apple-music-identity-guidelines>
- [B3] YouTube API Services, Branding Guidelines: <https://developers.google.com/youtube/terms/branding-guidelines>
