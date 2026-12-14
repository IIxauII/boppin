# What the App Store and Google Play ask of a web page that links to a store listing

Research for
[What do the App Store and Google Play ask of a web page that links to a store listing?](https://github.com/IIxauII/boppin/issues/383),
a ticket of
[Map: the icon on the first screen, the name of its page, and boppin.de's store links](https://github.com/IIxauII/boppin/issues/381).
Its facts feed
[How does boppin.de's page show its store links, and who sees which?](https://github.com/IIxauII/boppin/issues/384).

Read on 2026-12-14 from Apple's and Google's own pages only. Nothing was built and nothing ran on a device.

Each fact carries one of three marks:

- **Documented**: the store's own page says it. The rule is quoted and the page linked.
- **Measured**: the store's server answered so to a plain request on 2026-12-14. No browser, no script and no
  device took part, so what a page's script does afterwards is not covered.
- **Inferred**: it follows from the quoted rules, but no page read says it.

## The answer

1. **A plain row and a badge are both allowed.** A row of the page's own may name the store in plain text. It
   may not carry the Apple logo, the Google Play icon or the Google Play lockup: the only store graphic either
   store lets a download link carry is its badge.
2. **A badge is used as the store made it.** No recolouring, no redrawing, no own translation, for both stores.
   Apple: black badge (required once another store's badge is beside it), at least 40 px high, clear space a
   quarter of its height, first in the row of badges. Google: at least 28 px high, clear space a quarter of its
   height, the same size as the other store's badge or larger. Two badges of the same height, 40 px or more,
   meet both. Both stores publish a German badge.
3. **A credit line comes with either form for Apple, and with the badge for Google.** Apple asks for one
   credit line on the website, where its legal information is, naming every Apple trademark the site uses.
   Google asks for a notice that its marks are Google LLC's, with wording from its legal line generator, which
   could not be read here. For a plain row, Google's pages state no notice.
4. **Neither store's badge can be given out under the repository's licence.** Apple's licence to its badge is
   non-transferable and Google keeps the Google Play brand out of open-source assets. No page of either store
   speaks of repositories. The two ways that follow are inferred: load the badge from the store's own address
   (Apple offers one, Google documents none), or keep the file in the repository under a notice that it is the
   store's and outside the AGPL. A plain row needs no artwork and avoids the question.
5. **Addresses.** App Store: `https://apps.apple.com/app/id6841894901`. On an iPhone it opens the App Store app
   at the reader's own storefront. On a computer or an Android phone it shows the United States web page in
   English, so a German page links `https://apps.apple.com/de/app/id6841894901` to get the German one, which on
   an iPhone still ends at the reader's own storefront. Google Play:
   `https://play.google.com/store/apps/details?id=de.boppin`, one address for every country, shown in the
   browser's language. It answers 404 today.
6. **Before the listing is public, no Google Play badge and no row.** The "Get it on Google Play" badge is for
   driving downloads of something that is on Google Play, and the address has nothing to open. This matches
   the map's note that a store has a row only once its listing is public.

## The badges

### Where the artwork comes from

**App Store. Documented.** Apple's
[Marketing Resources and Identity Guidelines](https://developer.apple.com/app-store/marketing/guidelines/)
offer the badges as one archive ("Download Artwork (336 MB)") behind a click-through licence, and point to
[App Store Marketing Tools](https://toolbox.marketingtools.apple.com/app-store/) for single files:

> Generate embeddable code that leads to your App Store product page and displays an App Store badge, your app
> icon, or a QR code. You can also download specific badges based on language and style.

> Use only the badge artwork provided in these guidelines. Don’t use icons, logos, graphics, or images from
> www.apple.com to promote your app.

**Measured.** The tool's page for boppin
(`https://toolbox.marketingtools.apple.com/en-us/app-store/de/app/6841894901`) shows the badge from
`https://toolbox.marketingtools.apple.com/api/v2/badges/download-on-the-app-store/<black|white>/<locale>`.
That address answers without a sign-in or a click-through, with an SVG of 119.66 × 40 for `black/de-de`,
`white/de-de`, `black/en-us` and `white/en-us`. The tool's "Copy Embed" code is built in the browser and was
not read.

**Google Play. Documented.** Android's
[Brand guidelines](https://developer.android.com/distribute/marketing-tools/brand-guidelines) say:

> App developers distributing an Android app can find the Google Play badge in the Partner Marketing Hub. These
> visuals can be used in marketing materials.

Google's badge page is
[Lockups, icons, and badges](https://partnermarketinghub.withgoogle.com/brands/google-play/google-play/lockups-icons-badges/#badges)
on the Partner Marketing Hub. `https://play.google.com/intl/en_us/badges/`, the former badge generator, now
redirects there (measured). The page says:

> Don’t use outdated badge artwork. Always download the most recent version from Partner Marketing Hub.

Its download dialog asks for agreement to:

> Usage Requirements: I agree to use these assets in accordance with the guidelines and legal requirements
> outlined on this website. I understand that Google reserves the right to review and request changes to my
> final creative.

**Not read.** The page's list of files is filled in by a script. Which files and formats it holds, and whether
they download without a Partner Marketing Hub account, is not established. The hub's
[FAQ](https://partnermarketinghub.withgoogle.com/support/faq/) says of registration "Not just anyone may use
our brand assets – you must have an existing partnership with Google", while the badge page itself is public.

**Measured.** The former generator's image addresses still answer:
`https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png` and
`.../de_badge_web_generic.png` (646 × 250, reading "JETZT BEI Google Play"). No page read today documents
them, so they may be the outdated artwork the rule above forbids.

### Smallest size and clear space

| | App Store | Google Play |
| --- | --- | --- |
| Smallest height on screen | 40 px | 28 px |
| Smallest height in print | 10 mm | 0.3 inches / 7.6 mm |
| Clear space | a quarter of the badge's height | a quarter of the badge's height |
| Beside another store's badge | black badge, App Store badge first | same size as the others or larger |

**Documented**, Apple:

> Minimum clear space is equal to one-quarter the height of the badge. Don’t place photos, typography, or other
> graphic elements inside the minimum clear space.

> Minimum badge height is 10 mm for use in printed materials and 40 px for use onscreen. Select a size that is
> clearly legible but not dominant in the layout.

> When the badge is placed on advertising with very limited layout space, such as banners for mobile devices,
> select a badge size that is clearly legible on the target mobile devices. Minimum clear space for very
> limited layout space is equal to one-tenth the height of the badge.

> Use one App Store badge per layout or video. Place the badge in a subordinate position to the image or main
> message so that it isn’t the dominant artwork.

> Whenever one or more badges for other app platforms appear in the layout, use the preferred black badge.
> Place the App Store badge first in the lineup of badges.

**Documented**, Google:

> The badge height must be a minimum of 28px.

> When placing the Google Play badge with other application store badges, make sure the Google Play badge is
> the same size or larger than the other badges.

> Always be sure to leave enough clear space around the badge. To determine the minimum amount of clear space,
> use one-quarter of the height of the badge.

> Make sure to place the badge on an appropriate background. Use only solid backgrounds or simple background
> images that create enough contrast with the badge.

**Inferred.** Two badges side by side at one height of 40 px or more, the App Store's first, meet both stores'
rules. Whether Google's file carries empty space of its own around the badge, as the former generator's PNG
does, was not checked on the current artwork, so "same size" is to be judged on the drawn badge.

### Recolouring and redrawing

Neither store allows it. **Documented**, Apple:

> Use the preferred black badge in all marketing communications promoting your app. The gray border surrounding
> the black badge is part of the badge artwork and should not be modified.

> The alternative white badge is designed to give you greater versatility and can be used when the preferred
> black badge appears visually heavy in the layout. The alternative badge is suitable when only one badge
> appears in the layout and when it complements the colors used in the layout. If badges for other app
> platforms appear in your communication, use the preferred black badge, not the alternative white badge.

> Don’t modify, angle, or animate the App Store badge.

**Documented**, Google:

> Don’t change the badge color.

> Don’t remove or rearrange badge elements, or otherwise adjust the badge in any way.

> Don’t alter the scale of the wordmark or icon.

> Don’t use low-resolution badges or any badge with illegible text.

So the choice of colour is Apple's black or, alone on the page, Apple's white. Google's page names no second
colour. A badge in the page's own colours, or a row drawn to look like a badge, is out for both.

### German versions

**Documented**, Apple:

> Apple provides badge artwork with the modifiers Download on the and Pre-order on the translated into regional
> languages. The service mark App Store always appears in English. Never translate App Store or create your own
> localized badge.

"Deutsch" is in the list of languages that follows. **Measured**: the `de-de` badge exists at the address
above; its file is titled `Download_on_the_App_Store_Badge_DE_RGB_blk_092917`.

**Documented**, Google:

> When the marketing campaign is in a language other than English, use the localized badge version that aligns
> with the language of your marketing campaign.

The localized files are in a folder of the download list, which was not read. So a German page shows the
German badge and an English page the English one, for both stores.

### What else each store asks of the page

**App Store: a credit line. Documented**, under "Legal Requirements":

> Use the appropriate credit lines in all communications worldwide, listing all the Apple trademarks and
> products included in your communication and advertising. Include the credit lines only once in your
> communication or website, and place the credit lines wherever you provide legal notification. Follow standard
> practices for the placement of legal copy, such as creating additional screens or providing interactive
> links. When the App Store badge is used, credit both Apple and the Apple Logo.

> For distribution outside the United States, use one of the following international credit notices:
> ______ and______ are trademarks of Apple Inc., registered in the U.S. and other countries.
> ______ and______ are trademarks of Apple Inc.
> A translation of the legal notice and credit lines (but not the trademarks) can be used in materials
> distributed outside the U.S.

> Maintain clear-space requirements when credit lines follow the badge.

Trademark symbols stay off, since boppin.de is read outside the United States:

> Do not use trademark symbols on products, product documentation, or other product communications that will be
> distributed outside the United States.

> Don’t add symbols to headline copy or to the App Store badge artwork provided by Apple.

Apple's [Trademark List](https://www.apple.com/legal/intellectual-property/trademark/appletmlist.html) has
Apple, Apple logo and iPhone as trademarks and App Store as a service mark. **Inferred**, put together from
Apple's format and from the footer of Apple's own page: with the badge, "Apple and the Apple logo are
trademarks of Apple Inc., registered in the U.S. and other countries. App Store is a service mark of Apple
Inc., registered in the U.S. and other countries.", with iPhone added to the first sentence if the page names
it. The line may be in German on the German page, the marks themselves staying in English. The place is
inferred too: boppin.de's legal information is its privacy policy and terms page, so once there is enough.

**App Store: wording around the badge. Documented**:

> Always include a call to action to download your app.

> Refer to the correct product names your app supports, and avoid referring to iOS, macOS, tvOS, or watchOS in
> your marketing communications. Don’t refer to Apple devices generically as “smartphones” or “tablets.” Use
> the product names.

> For example, say app name for iPhone or app name for iPad, or use a phrase such as works with or compatible
> with. Don’t say iPhone app name.

and, under "Other Platforms":

> Apple product names can appear in copy along with the names of other app platforms or devices. List Apple
> products first.

**App Store: who may use the badge. Documented**, in the App Store Marketing Artwork License Agreement at the
foot of the guidelines:

> Apple grants You a limited, non-exclusive, non-transferable, royalty-free, worldwide license to use the App
> Store badge, the App Store icon, and certain product images provided to You by Apple under this Marketing
> Agreement [...] only in connection with Your applications that are available for download on the App Store
> (“Applications”) and only while You are a member of the Apple Developer Program.

**Google Play: approval. Documented**, in the hub's FAQ under "What doesn’t need Google’s permission?":

> You don’t need permission to use the Google Play badge in campaigns with fewer than 1 million estimated
> impressions. However, TV commercials, out-of-home marketing campaigns, or any campaign using the Google Play
> badge with more than 1 million estimated impressions must still be submitted for approval.

Android's Brand guidelines read more strictly ("All creatives that include or reference Android or Google
trademarks must be reviewed and fully approved by the Android brand team"). **Inferred**: the FAQ's sentence is
the specific rule for the badge, so a badge on boppin.de's page needs no request while the page stays under a
million views.

**Google Play: a notice. Documented**, in Google's
[Terms and Conditions](https://partnermarketinghub.withgoogle.com/brands/google/trademarks-and-terms/terms-and-conditions/)
for its brand features:

> If you are using Google Brand Features, please indicate that those features belong to us.

> Any use of the Google Brand Features must be accompanied by a notice that clearly indicates that the Google
> Brand Features are trademarks or distinctive brand features of Google LLC.

The wording comes from Google's
[Legal line generator](https://partnermarketinghub.withgoogle.com/tools/legal-line-generator/), by language and
by "featured" use (a logo or a headline) or "incidental" use (non-headline text). **Not read**: the generator
answers in the browser, so the German and English lines for Google Play are still to be taken from it. The
badge page itself asks for no credit line. The Terms and Conditions bind a use Google has approved, and the
plain-text rule below asks for no notice, so whether a plain row owes one is not stated; the generator's
"incidental" kind shows Google has a line for it.

**Google Play: only the badge links to a download. Documented**:

> Google Play badges can be used in marketing campaigns to promote content on Google Play. If you’re driving
> customers to download content on Google Play, please use Google Play badges rather than Google Play lockups.

> Don’t use the icon in marketing materials.

## A plain link in place of a badge

**Allowed by both. Documented** for Google, in the Brand Resource Center's
[guidance](https://about.google/brand-resource-center/guidance/), under "Go for it", the things that need no
request:

> Use Google in plain text. You can refer to Google or our products in an informational context in plain text
> in books, articles, websites, etc., as long as you follow our Trademark Rules. Refer to our Trademark List
> for the proper spelling.

> Link to our content. You can link to Google pages, content, videos, maps, etc. using hyperlinks, built-in
> embed tools, or QR codes.

**Documented** for Apple by its rules for copy, which allow the store's name in text: "It is correct to say
that an app is available on the App Store or can be downloaded from the App Store." Apple's guidelines open the
badge section with "Include App Store badges in all digital and printed marketing materials as a clear call to
action to get your app." **Inferred**: that sentence is about marketing materials, no rule read forbids a text
link without a badge, and a row on a page of rows is such a link.

**How the App Store's name is written. Documented**:

> Always typeset App Store with an uppercase A and an uppercase S followed by lowercase letters.

> Include only the article the before App Store and Mac App Store. Never include other descriptors; for
> example, don’t say iTunes App Store, Apple App Store, or iPhone App Store. Don’t add superlatives such as the
> best App Store. It is correct to say that an app is available on the App Store or can be downloaded from the
> App Store. Don’t use at the App Store. Don’t use the term downloadable.

> Always set Apple trademarks in English, even when they appear within text in a language other than English.

So "App Store" stays as it is in the German row, as do "iPhone" and "Apple". "boppin for iPhone" fits Apple's
rule; "iPhone app", "iOS app" and "Apple App Store" do not. The credit line above is owed for a plain row too,
since it lists "all the Apple trademarks and products included in your communication".

**How Google Play's name is written. Documented**: Google's
[trademark list](https://about.google/brand-resource-center/trademark-list/) has it as "Google Play™ store".
Its
[Trademark guidelines for proper usage](https://partnermarketinghub.withgoogle.com/brands/google/trademarks-and-terms/trademark-guidelines-for-proper-usage/)
say:

> Spell and capitalize the trademark exactly as shown in the Google trademarks list.

> Always distinguish the trademark from the surrounding text. For example, you can capitalize the first letter,
> capitalize or italicize the entire mark, place the mark in quotes, or use a different type style or font.

> Don’t remove, distort, or alter any element of a Google Brand Feature. You may not modify Google Brand
> Features by hyphenation or combination, or by shortening, abbreviating, or creating acronyms from Google
> Brand Features.

> Don’t display any Google Brand Features as the most prominent element in your content.

So the row says "Google Play", two words with both capitals, never "Play Store", "Google Playstore" or
"GPlay". Android's Brand guidelines also hold the sentence "Use of the "Google Play" name and the Google Play
Store icon is allowed only in association with devices licensed to access Google Play." **Inferred**: it is
written for makers of devices, and the plain-text rule above is the one that covers a website naming the
store.

**No store logo on a plain row. Documented**, Apple:

> Never use the Apple logo in place of the word Apple. Don’t use the standalone Apple logo.

and in
[Guidelines for Using Apple Trademarks and Copyrights](https://www.apple.com/legal/intellectual-property/guidelinesfor3rdparties.html):

> You may not use the Apple Logo or any other Apple-owned graphic symbol, logo, or icon on or in connection
> with web sites, products, packaging, manuals, promotional/advertising materials, or for any other purpose
> except pursuant to an express written trademark license from Apple, such as a reseller agreement.

Google: "Don’t use the icon in marketing materials" and "Don’t use the lockup as a badge or tile element"
(quoted from the badge page). A plain row therefore carries text and the page's own arrow, nothing of the
stores'.

## The artwork in a public repository

No page of either store speaks of source repositories. What they say about the artwork's terms is
**documented**; what that means for this repository is **inferred**.

The repository is public under the GNU AGPL v3.0 with a single copyright holder (`LICENSE`,
`CONTRIBUTING.md`). The AGPL lets everyone copy, change and pass on what it covers.

**Apple. Documented**, in the App Store Marketing Artwork License Agreement:

> [...] a limited, non-exclusive, non-transferable, royalty-free, worldwide license to use the App Store badge
> [...] only in connection with Your applications that are available for download on the App Store [...]

> You agree that Your use of the Artwork will be in strict compliance with the App Store Marketing and
> Advertising Guidelines for Developers [...]

> Apple shall remain the exclusive owner of all rights in the Artwork.

And on Marketing Tools, under every page:

> Embeddable widgets and promotional artwork are provided by Apple as an accommodation only. Apple assumes no
> responsibility for your use of any widget or promotional artwork, and makes no representation regarding their
> accuracy or performance. [...] Apple reserves the right to de-activate any widget at its sole discretion.

**Google. Documented**, in Android's Brand guidelines:

> The "Android" name, the Android logo, the "Google Play" brand, and other Google trademarks, are property of
> Google LLC and not part of the assets available through the Android Open Source Project.

and in Google's Terms and Conditions for brand features:

> [...] Google grants you a non-transferable, non-exclusive, royalty-free limited license to use Google’s
> Brand Features [...] for the sole purpose and only for the materials set forth therein.

> Except as set forth above, nothing herein grants or should be deemed to grant to you any right, title, or
> interest in or to the Google Brand Features.

**Inferred**, for both stores:

- The owner may use each badge on boppin.de. The owner cannot pass that permission on, and the AGPL would do
  just that for any file it covers, besides allowing the changes both stores forbid. A badge file therefore
  cannot be in the repository as a file under the AGPL.
- Nothing read forbids the file being there as the store's own, named as such: a notice beside it saying whose
  artwork it is, under which of the store's terms it is used, and that the repository's licence does not cover
  it. Neither store confirms this reading on a page, so it stays an inference; asking each store is the only
  way to make it a fact.
- Loading from the store's own address keeps the file out of the repository. Apple offers that address (the
  Marketing Tools one above) and may switch it off. Google documents none today; the former generator's
  addresses answer but may hold outdated artwork. Loading from a store also means the reader's browser calls
  that store when the page opens, and boppin.de's pages send an image policy (`img-src 'self' data:` plus the
  artwork sources, `website/test/layout.test.ts`) that would have to name the address.
- The repository already holds other owners' marks: the music apps' marks in `libs/catalog/src/marks.ts`,
  drawn from an icon set whose code is CC0 1.0, with a comment that the marks stay their owners' trademarks.
  The store badges differ in that their artwork itself comes under each store's terms, not under a free
  licence.
- A plain row uses no artwork, so none of this applies to it.

## The address

### App Store

**Documented.** Apple's own examples leave the country out. In
[Requesting App Store reviews](https://developer.apple.com/documentation/storekit/requesting-app-store-reviews):
`https://apps.apple.com/app/idYOURAPPSTOREID?action=write-review`. In App Store Connect's help on
[Campaign links](https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links/):
`https://apps.apple.com/app/apple-store/id123456789?pt=123456&ct=test1234&mt=8`, and, under "Why are users
being redirected to a different App Store storefront than the one in my campaign link?":

> This is expected behavior. The App Store automatically redirects each user to their own local storefront when
> they click your campaign link, regardless of which storefront the link points to. If your link includes a
> region code — such as /us/ , that code doesn't restrict where the link works. Users outside that region are
> still redirected to their local storefront. Your link works worldwide without any changes needed.

Which storefront is a reader's own is **documented** in
[Manage availability for your app on the App Store](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/manage-availability-for-your-app-on-the-app-store/):

> A customer’s Apple Account country or region setting determines the App Store country or region where they
> can purchase apps.

**Measured**, by asking for the address as three kinds of browser, with German as the preferred language:

| Asked as | `https://apps.apple.com/app/id6841894901` | `https://apps.apple.com/de/app/id6841894901` |
| --- | --- | --- |
| Safari on an iPhone | 301 to `itms-appss://apps.apple.com/app/id6841894901`, the App Store app's own scheme | 301 to `itms-appss://apps.apple.com/de/app/id6841894901` |
| Chrome on an Android phone | 301 to `https://apps.apple.com/us/app/boppin-music/id6841894901`, a web page in English (`lang="en-US"`) | 301 to `https://apps.apple.com/de/app/boppin-music/id6841894901`, a web page in German (`lang="de-DE"`) |
| Chrome on a computer | the same United States page in English | the same German page |

The web page says "Only for iPhone" and "Designed for iPhone. Not verified for macOS." It has a list to pick
another country or region.

Put together:

- **iPhone**: either address opens the App Store app (measured: the redirect to its scheme), at the reader's
  own storefront (documented, in the campaign links answer). What the app then shows was not run on a device.
- **Computer and Android phone**: the address without a country shows the United States page in English,
  whatever language the browser asks for (measured). The address with `/de/` shows the German page. Nobody can
  get the app there; the page only describes it. On a Mac the page may offer to open the App Store app; that
  was not measured.
- **Inferred**: for every reader's own store on an iPhone, the address without a country is enough, and it is
  the form Apple's own documentation writes. For the web page in the reader's language on other devices,
  boppin.de would put a country in the address itself. It already reads the reader's country
  (`website/src/reader-country.ts`) and language. Since a country in the address does not hold an iPhone
  reader to that storefront, `/de/` on the German page costs an iPhone reader nothing.
- The address Marketing Tools hands out for boppin is
  `https://apps.apple.com/de/app/boppin-music/id6841894901?itscg=30200&itsct=apps_box_link&mttnsubad=6841894901`.
  The name in the path and the three parameters are not needed for the address to work (measured: the short
  forms above answer). What the parameters record is not documented on the pages read.
- Apple's archived
  [Technical Q&A QA1633](https://developer.apple.com/library/archive/qa/qa1633/_index.html) describes
  `appstore.com/<appname>` short links as "ideal for use in offline communications materials", and says of
  the full addresses: "As a rule, always use these standard links when driving users to your app from your
  digital marketing communications." So the short links are not a form for boppin.de.

### Google Play

**Documented**, in
[Linking to Google Play](https://developer.android.com/distribute/marketing-tools/linking-to-google-play):

> Use the format below to deep-link directly to an app's Store listing page, where users can see the app
> description, screenshots, reviews and more, and then install it. [...]
> `https://play.google.com/store/apps/details?id=<package_name>`

> The table below provides a summary of the URIs currently supported by the Google Play (both on the web and in
> an Android application), as discussed in the previous sections.

For boppin: `https://play.google.com/store/apps/details?id=de.boppin`. The page names no country and no
language part of the address, and no other page read documents one.

**Measured**:

- `https://play.google.com/store/apps/details?id=de.boppin` answers 404 as a computer, an iPhone and an Android
  phone. The listing is not public.
- Google's own example address from that page answers 200 to all three, with no redirect. The page comes in the
  language the browser asks for (`lang="de"`, `lang="fr"`, `lang="en-US"`) and names itself with `&hl=<language>`
  added as its canonical address. So the address without `hl` already follows the reader's language.

**Inferred**, not documented on a page that could be read:

- **Android phone**: the link opens the Google Play Store app on the listing, in the country of the reader's
  Google account. The documentation says the format is supported "in an Android application" and shows an app
  sending it to the Play Store app; that a tap in a browser ends there too was not run on a device.
- **Computer**: the web page of the listing, where a signed-in reader can send the install to one of their
  Android devices.
- **iPhone**: the same web page, with nothing to install on that phone.
- **Country**: one address serves every country; which store a reader gets follows their Google account, not
  the address. Google Play Help's page on the Play country
  (`https://support.google.com/googleplay/answer/7431675`) would be the source and could not be read: Google
  answered the request with its check for automated traffic.

## Before a listing is public

**Documented**: Google's badge page gives each badge one purpose.

> Google Play badges can be used in marketing campaigns to promote content on Google Play.

Under "Get it on Google Play badge":

> Use this version to drive downloads on Google Play.

Under "Pre-register on Google Play badge":

> Use this version to drive pre-registration on Google Play.

No page read says in so many words that the badge is forbidden before a listing is public.

**Inferred**:

- The "Get it on Google Play" badge is not for an app that is not on Google Play: there is no content there to
  promote and no download to drive, and the address it would link answers 404 (measured).
- The "Pre-register on Google Play" badge is for a listing that takes pre-registrations, which is set up in
  Play Console and is itself a public listing. Without that, it has nothing to link either. Play Console
  Help's pages on pre-registration were not read.
- The name "Google Play" in plain text is allowed at any time under the plain-text rule, in an informational
  context. A row that opens nothing, or a sentence saying the app is on Google Play when it is not, would not
  be that.
- Apple's licence draws the same line for its badge: "only in connection with Your applications that are
  available for download on the App Store".

So the Google Play row and badge appear on the day the listing answers, not before.

## Pages read

All on 2026-12-14.

Apple:

- [Marketing Resources and Identity Guidelines](https://developer.apple.com/app-store/marketing/guidelines/),
  with the App Store Marketing Artwork License Agreement at its foot (dated 08/15/17). Read in full.
- [App Store Marketing Tools](https://toolbox.marketingtools.apple.com/app-store/) and its page for boppin,
  `https://toolbox.marketingtools.apple.com/en-us/app-store/de/app/6841894901`. Read as served; the embed code
  the page builds in the browser was not.
- [Guidelines for Using Apple Trademarks and Copyrights](https://www.apple.com/legal/intellectual-property/guidelinesfor3rdparties.html).
- [Apple Trademark List](https://www.apple.com/legal/intellectual-property/trademark/appletmlist.html), for
  Apple, Apple logo, iPhone and App Store.
- [Campaign links](https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links/),
  App Store Connect Analytics help.
- [Manage availability for your app on the App Store](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/manage-availability-for-your-app-on-the-app-store/),
  App Store Connect help.
- [Requesting App Store reviews](https://developer.apple.com/documentation/storekit/requesting-app-store-reviews),
  StoreKit documentation, for the form of the address.
- [Technical Q&A QA1633](https://developer.apple.com/library/archive/qa/qa1633/_index.html) and
  [QA1629](https://developer.apple.com/library/archive/qa/qa1629/_index.html), both in Apple's documentation
  archive.

Google:

- [Lockups, icons, and badges](https://partnermarketinghub.withgoogle.com/brands/google-play/google-play/lockups-icons-badges/#badges),
  Partner Marketing Hub. The text was read; the pictures that show each rule and the list of files were not.
- [Introducing Google Play](https://partnermarketinghub.withgoogle.com/brands/google-play/brand-introduction/),
  Partner Marketing Hub.
- [FAQ](https://partnermarketinghub.withgoogle.com/support/faq/) and
  [Asset approval](https://partnermarketinghub.withgoogle.com/asset-approval/), Partner Marketing Hub.
- [Legal line generator](https://partnermarketinghub.withgoogle.com/tools/legal-line-generator/): its
  instructions, not the lines it generates.
- [Terms and Conditions](https://partnermarketinghub.withgoogle.com/brands/google/trademarks-and-terms/terms-and-conditions/)
  and
  [Trademark guidelines for proper usage](https://partnermarketinghub.withgoogle.com/brands/google/trademarks-and-terms/trademark-guidelines-for-proper-usage/).
- Brand Resource Center: [guidance](https://about.google/brand-resource-center/guidance/) and
  [trademark list](https://about.google/brand-resource-center/trademark-list/).
- [Brand guidelines](https://developer.android.com/distribute/marketing-tools/brand-guidelines), Android
  Developers, last updated 2026-11-30.
- [Linking to Google Play](https://developer.android.com/distribute/marketing-tools/linking-to-google-play),
  Android Developers, last updated 2026-10-23, and its copy at
  `https://google.play/business/brand-and-marketing/linking-google-play/`.

Could not be read:

- `https://support.google.com/googleplay/answer/7431675` (Google Play Help on the Play country): Google's
  check for automated traffic answered in its place, twice.
- The file list and the localized folder on Google's badge page, the lines of the Legal line generator, and
  the embed code of Apple's Marketing Tools: each is built by a script in the browser.
- `https://developer.apple.com/app-store/marketing/guidelines/de/`: 404. The guidelines were read in English.
- `https://partnermarketinghub.withgoogle.com/brands/google-play/visual-identity/badge-guidelines/`, which
  Google Play's own page on linking still points to: 404.
- Apple's 336 MB artwork archive was not downloaded: it sits behind the licence click-through, and the single
  badge files were enough.
