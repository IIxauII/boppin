# App identity: is the name "boppin" free, and what do the identifiers lock in?

Research for [#10](https://github.com/IIxauII/boppin/issues/10), part of the map in
[#2](https://github.com/IIxauII/boppin/issues/2). Every source was read on **2026-11-30**.

The trade mark part is a first look at public registers. It is not legal advice and not a clearance search.

Words used below:

- **Storefront**: the App Store of one country (`us`, `de`, ...).
- **Bundle ID**: the identifier of an iOS app, such as `com.example.app`.
- **Application ID** (also "package name"): the identifier of an Android app.
- **Team ID**: the 10-character ID of an Apple developer membership. Apple puts it in front of the bundle ID to form the full app identifier.
- **Nice class**: the numbered category of goods or services a trade mark is registered for. Class 9 is downloadable software, 38 telecommunications, 41 entertainment and education, 42 online software and IT services.
- **DSA**: the EU Digital Services Act, which makes stores show contact details of "traders".

## Short answer

1. **Stores**: no app is called exactly "Boppin" on the App Store (14 storefronts searched) or on Google Play (4 countries searched). Near names exist on the App Store: a family of games called "Boppin Bunnies", "Boppin Ghosts" and so on, an active watch-together app called "Bopin", a new messenger called "BOPin", and a US events app called "Boppn". A name held by an unreleased or removed App Store record cannot be seen from outside; only creating the app record in App Store Connect settles it.
2. **Trade marks**: no live BOPPIN mark was found for software or online services (classes 9, 38, 42) in the German register, which also carries EU marks. In the US, **BOPPN** is registered in class 9 for a mobile app (scavenger hunts) and **BOPPIN'** in class 41 for dance teaching. BOPPN sounds the same as "boppin" and covers a mobile app, so it is the hit to put in front of a lawyer before a US release. The EUIPO, USPTO and WIPO search tools themselves could not be queried from this environment (see [Limits](#limits)).
3. **Fixed forever**: the iOS bundle ID (from the first uploaded build, TestFlight included), the App Store SKU, the Android application ID (permanent and never reusable), and the choice between a Google-generated and a self-supplied Android app signing key (changeable only before the first release to open testing or production).
4. **Changeable**: the store name and subtitle, the whole listing, the Play developer name, the Android upload key (reset on request), the Android app signing key (by "upgrade", with limits), and the account that owns the app (both stores transfer apps).
5. **Identifiers**: `de.boppin` is the exact reverse of `boppin.de` and is valid as it stands on both platforms. The two platforms need not match; nothing in either store links them. The iOS share extension needs its own bundle ID, and it must start with the app's bundle ID. Android needs no second ID for receiving shares.
6. **Developer name**: an individual Apple account shows the personal legal name as the seller and cannot show anything else. An individual Play account shows a freely chosen developer name, plus the legal name, country and an email address. Organisation accounts show the organisation's name on both, and need a D-U-N-S number on both.

## 1. The name in the stores

### App Store

**Method**: the iTunes Search API, `https://itunes.apple.com/search?term=<term>&entity=software&country=<cc>&limit=50`.

- `boppin` and `bopin` in 14 storefronts: us, gb, de, fr, at, ch, nl, es, it, ca, au, jp, se, br.
- `bopping`, `boppin'` and `bop in` in us, gb, de, fr.
- `boppn`, `bop pin`, `boppin music`, `boppin link` and `bop` in us and de.
- `boppin` again with `entity=iPadSoftware` and `entity=macSoftware` in us and de (iPad: the same list; Mac: nothing).

**Result**: no app named exactly "Boppin". Among 544 name-and-storefront pairs collected, no two apps shared a name in one storefront.

Apps whose name is "boppin" or one letter away:

| Name on the store | Seller | Category | First release | Last update | Seen in | What it is |
|---|---|---|---|---|---|---|
| Boppin Bunnies, Boppin Ghosts, Boppin Leprechauns, Boppin Pirates, Boppin Santa, Boppin Sharks | JS Digital Productions, Inc. | Games | 2015 to 2019 | between 2024-11 and 2026-03 | all 14 | Six tap games, no ratings shown. The same seller's "Alien Games" has the bundle ID `com.jsdigital.boppin-aliens`. |
| Bopin: Watch YouTube Together | Bopin AB | Entertainment, Social Networking | 2015-04-15 | 2026-11-26 (v15.5.4) | all 14 | Watch YouTube in sync with friends. Bundle ID `com.cinemeet.Cinemeet`, site `bopin.live`. Actively maintained. |
| BOPin | an individual developer | Social Networking | 2026-10-18 | 2026-10-18 (v1.0) | 13 of 14 (not returned in fr) | Private messenger that connects people by PIN. |
| Boppn | Boppn LLC | Social Networking | 2024-08-01 | 2026-11-12 (v1.39) | us (searched in us and de only) | Scavenger hunts and team events. Owner of the US mark BOPPN, see section 2. |

Music apps built on "bop" (further from the name, closer to the product):

| Name on the store | Seller | Category | Last update | Seen in |
|---|---|---|---|---|
| bopdrop - social music | Bopdrop Inc. | Music | 2026-11-26 | us (about 3,700 ratings) |
| Bop - Better Music | Bop App LLC | Music | 2026-04-17 | us |
| Bop Karaoke | Bop Games Inc. | Entertainment, Music | 2026-11-27 | us, de |
| Boppy: AI Music Generator | an individual developer | Music | 2026-11-22 | us |
| BopQuiz - Errate das Lied | an individual developer | Games | 2026-10-12 | us, de |

None of these turns one music app's song link into a link for every music app.

### Google Play

**Method**: the public search page, `https://play.google.com/store/search?q=<term>&c=apps&hl=en&gl=<CC>`, for `boppin`, `bopping`, `boppin'`, `bop in`, `bopin` and `boppn` in US, DE, GB and FR, reading the first results (up to 30 per query).

**Result**: no app titled Boppin, Bopin, Boppn or Bopping. The nearest titles:

| Title | Package | Category | Downloads | Last update |
|---|---|---|---|---|
| Boppr | `me.boppr` | Business | 1K+ | 2026-11-09 |
| Bopp | `com.viiimax.bopp.app` | Social | 500+ | 2026-10-31 |
| Boppo | `com.boppo.app` | Tools | 1K+ | 2026-11-29 |
| Bopple: Order local takeaway | `me.boppl` | not read | not read | not read |

Bopin (Bopin AB) and Boppn did not appear on Play.

The public details page `https://play.google.com/store/apps/details?id=<id>` answered "Not Found" for `de.boppin`, `de.boppin.app`, `com.boppin`, `com.boppin.app`, `com.boppin.android` and `app.boppin`. That shows no published app under those IDs in the US listing. It does not prove the IDs were never registered: Play says package names "can't be deleted or re-used", and an unpublished app keeps its name. Only Play Console tells, when the app is created.

### The stores' rules on duplicate names and on subtitles

**App Store**

- The name is 2 to 30 characters and is localised: "The localized name of your app as it appears on App Store product pages" ([App information](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information)).
- Uniqueness is enforced, and Apple states it per localisation, not per storefront: "You can use an app name for one app per localization. [...] If another developer is using the app name and you have trademark rights to it, you can submit a claim." ([Add a new app](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app)). How Apple compares two names (exact text, case, punctuation) is not documented.
- Review guideline 2.3.7: "Choose a unique app name [...] App names must be limited to 30 characters." Guideline 4.1(c): "You cannot use another developer's icon, brand, or product name in your app's icon or name, without approval from the developer." ([App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)).
- The name can be edited until the app is submitted for review, and afterwards with a new version (App information page above).
- The subtitle is a separate field of up to 30 characters shown under the name, changeable with a new version ([Creating your product page](https://developer.apple.com/app-store/product-page/)). Existing apps show that a taken short name is commonly worked around inside the name field itself, as "Bopin: Watch YouTube Together" does.
- Removing an app gives the name up: "If you remove an app, you'll lose ownership of the app name." ([Remove an app](https://developer.apple.com/help/app-store-connect/create-an-app-record/remove-an-app)).
- A reservation period for names of apps with no uploaded build (often quoted as 180 days) is not stated on any current Apple page read here.

**Google Play**

- The app name is at most 30 characters and "You can change this later" ([Create and set up your app](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en)).
- No Play page states that app names must be unique; only package names are: "Package names for app files are unique and permanent" (same page). The search results collected here contain two different apps with the same title ("Balloon Pop Kids Learning Game", packages `com.freeBabyGames.balloonPopKids` and `ge.bebi.balloon.pop.game`).
- What limits a duplicate name on Play is policy, not a uniqueness check: the [Impersonation policy](https://support.google.com/googleplay/android-developer/answer/9888374?hl=en) forbids "App titles and icons that are so similar to those of existing products or services that users may be misled", and the [Metadata policy](https://support.google.com/googleplay/android-developer/answer/9898842?hl=en) sets the 30-character title limit and bans emojis, ALL CAPS that are not part of the brand, and ranking or price claims in the title.
- Play has no subtitle. The nearest field is the short description, limited to 80 characters ([Add preview assets](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en)).

## 2. Trade marks: a first look

This is not legal advice. A register search finds registered and applied-for marks only. It does not find unregistered rights (company names, band names, titles), does not judge likelihood of confusion, and is no substitute for a clearance search by a trade mark attorney.

### Germany and the EU: DPMAregister

**Method**: the basic trade mark search of [DPMAregister](https://register.dpma.de/DPMAregister/marke/basis), the German Patent and Trade Mark Office's register, with all three data sets ticked: national marks, EU trade marks ("Unionsmarken") and international registrations. Searched without a class filter, so classes 9, 38, 41 and 42 are included.

| Query | Hits |
|---|---|
| `boppin`, `boppin*`, `*boppin*` | 4 (below) |
| `bopin`, `bopin*` | 1: BOPIN HOUSEWARE, EU mark 017913688, classes 8, 11, 21, 24 (kitchenware), registered, owner Zhejiang Lotoe Kitchenware Co., Ltd |
| `bopping` | 0 |
| `boppn` | 0 |

| Mark | Number | Type | Classes | Status | Owner | Goods and services |
|---|---|---|---|---|---|---|
| BOPPIN' BUNNIES | EU 013858022 | word | 9, 15, 16, 28, 35, 41 | **expired** 2025-03-20 | not shown | Educational and game software, sound recordings, musical instruments, teaching material about music, movement and dance |
| Boppin' bunnies Live Music for Little Ones | EU 017925770 | figurative | 16, 35, 41 | registered, runs to 2028-07-02 | BB LICENCING UK LTD | Teaching material and printed matter about music, movement and dance; class 35 and 41 services not read in full |
| BOPPIN' BUGZ | EU 016307399 | word | 28 | registered, runs to 2027-02-01 | John Mills Limited | Toys, games, electronic toys |
| Boppin B | DE 304588660 | word | 41, 9 | **deleted**, file destroyed | a civil-law partnership behind a band of that name | not read (file destroyed) |

Reading: no live mark consisting of BOPPIN alone, and no live BOPPIN mark in classes 9, 38 or 42. The two live "Boppin'" marks are for toys and for children's music classes. A lapsed registration does not end rights a name may hold without registration; whether the band still performs under the name was not checked.

Bopin AB, the seller of the "Bopin" app, has no BOPIN mark in these data sets. National registers of other EU states (Sweden, for one) were not searched.

### United States: USPTO

**Method**: the USPTO's search tool could not be queried from here. Candidate marks were found through a web search of third-party indexes and then each one was read on the USPTO's own status pages (TSDR, `https://tsdr.uspto.gov/#caseNumber=<serial>&caseType=SERIAL_NO&searchType=statusSearch`). The list is therefore **not complete**.

| Mark | Serial / registration | Class | Status | Owner | Goods and services |
|---|---|---|---|---|---|
| **BOPPN** | 99076641 / 8010537 | 9 | **live**, registered 2025-11-04 | Boppn LLC (New York) | "Downloadable software in the nature of a mobile application for participating in and purchasing tickets to competitive scavenger hunts conducted in various cities [...]" |
| **BOPPIN'** | 97713740 / 7553160 | 41 | **live**, registered 2024-10-29 | Boppin' Babies Dance, LLC (New York) | "Dance instruction; Dance instruction for children; Education services, namely, providing classes and instruction in the field of dance" |
| BOPPIN | 74484107 | 28 | dead, abandoned 1996-04-04 | Apogee Software | "computer game software for entertainment purposes" |
| BOPPIN' ROCKERS | 76338882 | 28 | dead, abandoned 2003-05-13 | Trendmasters, Inc. | Dolls and doll accessories |
| BOPPIN' STRAWBERRY | 76295631 / 2588241 | 32 | live, renewed 2022 | The Coca-Cola Company | Fruit drinks |
| BOPINYOU | 98279233 / 7619403 | 9 | live, registered 2024-12-24 | Qianchuang Technology (Huizhou) Co., Ltd | Intercoms, chargers for electric vehicles |

Reading: BOPPN is the one to take seriously. It is a registered word mark for a downloadable mobile app, it differs from "boppin" by one letter and is pronounced the same, and its owner ships an app of that name on the US App Store. The goods differ in purpose (event games against music links); whether that is enough is exactly the question a first look cannot answer. BOPPIN' in class 41 covers dance teaching only.

### WIPO

The [WIPO Global Brand Database](https://branddb.wipo.int/) sits behind a captcha and returned no results to an automated read. International registrations were covered only as far as DPMAregister carries them (its "internationale Marken" data set; whether that includes registrations that name the EU but not Germany was not confirmed).

### Other earlier uses, outside the registers

- `boppin.com` redirects to an unrelated personal site. It is not the product's domain, so `com.boppin` would name a domain the product does not hold.
- "Boppin" was a 1990s computer game by Apogee Software; its US application was abandoned in 1996.

## 3. What is fixed and what can change

### iOS and the App Store

| Thing | Fixed? | Source |
|---|---|---|
| Bundle ID | **Fixed** once the first build is uploaded: "You can't change this property after you upload a build." The explicit App ID behind it can then not be deleted either. A TestFlight build is uploaded the same way, so it counts (inferred; the pages say "a build" without exception). | [App information](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information), [CFBundleIdentifier](https://developer.apple.com/documentation/bundleresources/information-property-list/cfbundleidentifier) |
| SKU (an internal tracking ID, never shown to users) | **Fixed** when the app record is created: "You can't change the SKU after you add the app to your account." | App information |
| Apple ID of the app (the number in the store URL) | **Fixed**, generated by Apple | App information |
| Bundle ID of a removed app | **Never reusable** if a build was uploaded: "if you've uploaded a build, your bundle ID can't be reused" | [Remove an app](https://developer.apple.com/help/app-store-connect/create-an-app-record/remove-an-app) |
| Team ID | Stays with the membership. Changes for an app only when the app is transferred to another account. Apple Developer Support states it stays the same when an individual membership becomes an organisation one; that is a forum reply, not documentation. | [Overview of app transfer](https://developer.apple.com/help/app-store-connect/transfer-an-app/overview-of-app-transfer), [forum reply, Oct 2026](https://developer.apple.com/forums/thread/853310) |
| Developer name of an organisation | **Fixed** when the first app is added: a registered trade name may be entered then, and it cannot be edited later | [Set your developer name](https://developer.apple.com/help/app-store-connect/create-an-app-record/set-your-developer-name) |
| Developer name of an individual | Always the personal legal name; changes only with documents proving a legal name change | Set your developer name, [Update your account information](https://developer.apple.com/help/account/manage-your-team/update-your-account-information/) |
| App name | Changeable until review, then with each new version | App information |
| Subtitle, description, screenshots, category | Changeable; the subtitle with a new version | [Creating your product page](https://developer.apple.com/app-store/product-page/) |
| Primary language | Changeable "at any time" | App information |
| Name shown under the icon on the phone | Changeable with any update; it is a value in the app, not in the store record | inferred: it is not among the fixed properties above |
| Individual to organisation membership | Possible on request; needs a D-U-N-S number and being the organisation's founder or co-founder | Update your account information |
| Owner account | Changeable by app transfer, once the app has had at least one released version. The app "maintains its Bundle ID", ratings and reviews; users keep getting updates. | Overview of app transfer, [App transfer criteria](https://developer.apple.com/help/app-store-connect/transfer-an-app/app-transfer-criteria) |

What a transfer costs, because the Team ID changes: "Keychain sharing continues to work only until the app is updated. [...] After the update, users must re-login once", and app groups have to be re-registered under the receiving account (Overview of app transfer). The website's `apple-app-site-association` file, which lists apps as Team ID plus bundle ID (`ABCDE12345.com.example.app` in [Apple's example](https://developer.apple.com/documentation/xcode/supporting-associated-domains)), would need the new Team ID too (inferred from that format).

### Android and Google Play

| Thing | Fixed? | Source |
|---|---|---|
| Application ID (package name) | **Fixed** and **never reusable**: "Package names for app files are unique and permanent, so name them carefully. Package names can't be deleted or re-used." Changing it later makes "a completely different app" for Play. | [Create and set up your app](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en), [Configure the app module](https://developer.android.com/build/configure-app-module) |
| Who generates the app signing key | **Fixed at the first wider release**: a new app is "automatically enrolled in quantum-ready, hybrid signing with Google-generated keys"; supplying an own key instead is possible only "before a release is rolled out in the open testing or production track". | [Use Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756?hl=en) |
| App signing key (held by Google, signs what users install) | Not freely changeable. "If your app signing key is compromised, or you need a cryptographically stronger key, you can request an annual key upgrade for all installs on Android 17 (API level 37) or higher." Older Android versions keep trusting the earlier classical key to varying degrees. A self-managed key that is lost "cannot be reset". | Use Play App Signing |
| Upload key (kept by the developer, signs what is uploaded) | **Resettable**: "If you lose your upload key or suspect that it was compromised, you are not locked out of your app." A new key's certificate is uploaded through "Request upload key reset" in Play Console. | Use Play App Signing |
| App name, short and full description, graphics, category | Changeable | Create and set up your app |
| Developer name | Changeable: "Your developer name appears on Google Play, and you can change this name at any time." | [Required information to create a developer account](https://support.google.com/googleplay/android-developer/answer/13628312?hl=en) |
| Account type | Personal to organisation is possible (needs a D-U-N-S number and a verified personal account). The reverse is not: "You can't change the account type from an organization to an individual account." | [Update developer identity details](https://support.google.com/googleplay/android-developer/answer/16260648?hl=en) |
| Owner account | Changeable by app transfer: "Google Play transfers all users, statistics, data, comments, ratings, subscriptions". Test groups, promotions and some reports do not move. A new target account costs the US$25 registration fee. | [Transfer apps to a different developer account](https://support.google.com/googleplay/android-developer/answer/6230247?hl=en) |

What the signing key locks in beyond itself: its certificate fingerprints are what outside services and the product's own website trust. "Update your assetlinks.json file with these fingerprints if you use Android App Links", and with the new hybrid signing "you must copy the fingerprints for three keys" (Use Play App Signing). The two Play pages word the key upgrade differently (the transfer page still says "for new installs"); the signing page is the newer text.

## 4. Identifier conventions for a product at boppin.de

**Reverse-domain form.** Both platforms recommend it. Apple: "Typically, you use a reverse-DNS format for bundle ID strings" (CFBundleIdentifier). Android's example is `com.example.myapp` (Configure the app module). The Java convention behind it: "Companies use their reversed Internet domain name to begin their package names" ([Naming a Package](https://docs.oracle.com/javase/tutorial/java/package/namingpkgs.html)). The reverse of `boppin.de` is `de.boppin`. Neither store's documentation says it checks that the developer holds the domain; the convention exists to keep identifiers unique.

**Allowed characters.**

| | iOS bundle ID | Android application ID |
|---|---|---|
| Letters and digits | yes | yes |
| Hyphen `-` | **allowed** | **not allowed** |
| Underscore `_` | **not allowed** | allowed |
| Segments | no rule stated | "at least two segments (one or more dots)", and "Each segment must start with a letter" |
| Case | Apple contradicts itself: the reference says "Bundle IDs are case-insensitive", Xcode Help says "Bundle IDs are case sensitive" | upper and lower case are both allowed; the Java convention is "all lower case" |

Sources: [CFBundleIdentifier](https://developer.apple.com/documentation/bundleresources/information-property-list/cfbundleidentifier), [Xcode Help: What is a bundle ID?](https://help.apple.com/xcode/mac/current/en.lproj/deve70ea917b.html), [Configure the app module](https://developer.android.com/build/configure-app-module), Naming a Package.

What follows: an identifier made of lower-case letters, digits and dots only is valid on both platforms and avoids the case question. `boppin.de` has no hyphen and no leading digit, so `de.boppin` needs no adjusting (a hyphenated domain would have become an underscore on Android and could not match iOS).

**Must iOS and Android match?** No. Neither store's documentation asks for it, and the stores do not know about each other's identifiers. The only place both appear together is the product's own website, in two separate files: `apple-app-site-association` (Team ID plus bundle ID) and `assetlinks.json` (package name plus signing-key fingerprints). Matching is a convenience for people reading configuration, logs and dashboards, nothing more.

**The share extension (iOS).** It is a separate bundle inside the app and needs its own bundle ID, which must start with the app's: "The App Store requires that every embedded executable bundle have a bundle ID that is prefixed with the parent bundle ID. For example, if an iOS app with bundle ID com.example.foo has an embedded iOS Share Extension, the extension's bundle ID must start with com.example.foo." (Xcode Help). The part after the prefix is free. If the app and the extension share data, they do it through an app group, whose ID "must begin with group. and then a custom string" ([Configuring app groups](https://developer.apple.com/documentation/xcode/configuring-app-groups)); the extension otherwise has no access to the app's storage ([App Extension Programming Guide](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/ExtensionScenarios.html)). Whether the extension's own bundle ID can be renamed in a later update is not documented; no page lists it as fixed.

**Receiving shares (Android).** No second identifier: the app declares an intent filter for `ACTION_SEND` on one of its activities in the manifest ([Receive simple data from other apps](https://developer.android.com/training/sharing/receive)).

**Application ID and code namespace (Android).** They are separate settings. Google recommends keeping them the same and setting the application ID explicitly, so a later code reorganisation cannot change it (Configure the app module).

## 5. How the developer name is shown

### App Store

| | Individual | Organisation |
|---|---|---|
| Name under the app | The personal legal name: "Your name will be displayed as the seller name of your apps on the App Store." No trade name is possible: "The developer name is the same as your legal name." | The legal entity name, or a registered trade name entered when the first app is added. "We do not accept DBAs, fictitious business names, trade names, or branches" as the enrolling entity itself. |
| Needed to enrol | Legal name, address (no P.O. box), phone | A legal entity and a D-U-N-S number (a free business identifier from Dun & Bradstreet) |
| EU contact details (DSA), if the account declares itself a trader | "Address or P.O. Box", phone number and email address, shown on the product page in the EU | The address tied to the D-U-N-S number, plus phone number and email address |
| If declared not a trader | No contact details; EU users are told that consumer protection law does not apply to contracts with this developer | the same |

Sources: [Enrollment](https://developer.apple.com/programs/enroll/), [Set your developer name](https://developer.apple.com/help/app-store-connect/create-an-app-record/set-your-developer-name), [DSA trader requirements](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements). Apple's test for a trader: someone "acting [...] for purposes relating to his or her trade, business, craft or profession"; "if you're a hobbyist and you developed your app with no intention of commercializing it, you may not be considered a trader."

### Google Play

| | Personal account | Organisation account |
|---|---|---|
| Developer name | Freely chosen, "can be different from your legal name", changeable at any time | the same |
| Also shown | "Google displays your legal name, your country (based on your legal address), and your developer email address on Google Play. If you monetize on Google Play, Google displays your full address." | "Google displays your legal name, D-U-N-S number, legal address, developer email address, and developer phone number on Google Play." |
| Trader status | Shown where required, "such as the European Economic Area and United Kingdom"; some regions require a phone number or full address to be shown as well | the same |
| Needed | Legal name and address from a Google payments profile, verified | A D-U-N-S number; "You can't create an organization developer account without a valid D-U-N-S number." |

Sources: [Required information to create a developer account](https://support.google.com/googleplay/android-developer/answer/13628312?hl=en), [Choose a developer account type](https://support.google.com/googleplay/android-developer/answer/13634885?hl=en). Google says to choose a personal account "if you're a student, hobbyist, or amateur developer" and an organisation account for "commercial, industrial, professional, or governmental activities".

The difference that matters: on Play the brand can be the developer name on either account type, with the legal name shown beside it. On the App Store an individual account shows the legal name and nothing else.

## 6. Candidate identifier sets

The store name is the owner's choice and is not proposed here. Each set gives the iOS bundle ID, the share extension's bundle ID, the app group, and the Android application ID. The extension suffix `share` is a placeholder for the shape, not a proposal for the wording.

### A. The bare reverse domain

- iOS: `de.boppin`, extension `de.boppin.share`, group `group.de.boppin`
- Android: `de.boppin`

For:
- The exact reverse of the product's domain; nothing invented.
- Valid on both platforms as it stands (two segments is Android's minimum; lower-case letters and dots only).
- Identical on both platforms, and the shortest form in the Play URL (`details?id=de.boppin`).

Against:
- The app sits at the root of the namespace. Anything added later (a second app, a build variant such as `de.boppin.debug`, a watch or Mac target) has an ID that starts with the app's own ID. On iOS that prefix is the mark of an embedded bundle, so a sibling app would read as a child of this one. No Apple page forbids it; it is a readability cost, not a rule.
- Both documentation sets show the `<reverse domain>.<product>` shape in their examples (`com.example.myapp`, `com.example.foo`); a bare reverse domain is the less common form.

### B. Reverse domain plus a product segment

- iOS: `de.boppin.app`, extension `de.boppin.app.share`, group `group.de.boppin`
- Android: `de.boppin.app`

For:
- The domain is the namespace and the app is one name in it, as in both platforms' examples. Later identifiers get sibling names (`de.boppin.<other>`).
- Identical on both platforms; valid on both.
- The app group can stay at the namespace level and serve more than one target.

Against:
- `app` carries no information; it is there only to make room.
- Longer in the Play URL and everywhere the identifier is typed.
- If no second identifier ever appears, the extra segment bought nothing.

### C. One identifier per platform

- iOS: `de.boppin.ios`, extension `de.boppin.ios.share`, group `group.de.boppin`
- Android: `de.boppin.android`

For:
- Each string says which app it is wherever both show up side by side (crash reports, back-end logs, service consoles).
- Leaves the namespace root free, like B.

Against:
- Nothing requires the two to differ, so the suffix repeats what each store already knows.
- On Apple platforms one bundle ID is shared by the iOS, Mac and TV versions of one purchase ("must use the same App Store Connect record and have the same bundle ID", Xcode Help), so `.ios` becomes wrong the day another Apple platform joins.
- Two strings to keep straight instead of one.

Not a candidate: anything under `com.boppin`. The product does not hold `boppin.com`.

## Limits

What was measured, and what was not:

- **Measured**: the App Store searches and Play searches described above; the DPMAregister searches; the six USPTO status pages; every quoted documentation page.
- **Not reachable from here**: EUIPO eSearch (connection refused), TMview (host did not resolve), the USPTO trade mark search tool (it is a browser application; no automated query was run against it), the WIPO Global Brand Database (captcha). EU trade marks were read through DPMAregister instead, which carries them. The US list comes from web-search leads and is incomplete.
- **Not searched**: the UK register and other national registers; unregistered rights; company registers.
- **Cannot be seen from outside**: App Store names held by unreleased or removed app records, and Play package names registered but not published.

To close the gaps by hand, in a browser:

- EUIPO: `https://euipo.europa.eu/eSearch/#basic/1+1+1+1/100+100+100+100/boppin`
- USPTO: `https://tmsearch.uspto.gov/search/search-information`, searching `boppin`, `boppn`, `bopin`, `bopping`
- WIPO: `https://branddb.wipo.int/`
- App Store Connect: creating the app record shows at once whether the name is free. It fixes the SKU but not yet the bundle ID's fate, which is sealed by the first build upload.

## Questions this surfaced

1. **Individual or organisation account, per store?** It decides whether a personal legal name is the public seller name (App Store, individual: always) and what else is shown. It also decides the need for a D-U-N-S number. Moving from individual to organisation later is possible on both stores. Apple does not document what the developer name becomes after such a move for an account that already has apps.
2. **Trader or not under the DSA?** It decides whether an address, phone number and email are shown on EU product pages.
3. **BOPPN in the US**: release in the US storefront as is, have the name checked by a trade mark attorney first, or leave the US out of the first release? The same check would cover "Bopin" (Bopin AB), which has an active app but no mark found here.
4. **Reserve the name early?** An App Store Connect record can be created before any build exists, which claims the name and fixes only the SKU. Whether and when to do that is a decision, not a research question.
