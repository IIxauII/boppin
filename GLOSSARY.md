# boppin

boppin turns a song link from one music app into a short link that opens the same song in every music app.

## Songs and links

**Music app**:
An app for listening to or buying music, such as Spotify or Apple Music.
_Avoid_: App (alone), service, provider, platform

**Source music app**:
The music app a link came from, where boppin reads the song's details.
_Avoid_: Source app, input provider, origin

**Catalog**:
The list of every music app boppin links to.
_Avoid_: Catalogue, provider list

**Bop**:
One song as boppin knows it, with a link to it in each music app.
_Avoid_: Share, recording, result

**Real link**:
A link that opens the song itself in a music app.
_Avoid_: Match, direct link

**Search link**:
A link that opens a music app's search for the song, standing in for a missing real link.
_Avoid_: Fallback, search (alone)

## Making a bop

**Paste box**:
The one field that takes a song link or a song search.
_Avoid_: Search box (a music app has one), input, URL field

**Song search**:
Finding a song by words in the paste box instead of a link.
_Avoid_: Freetext search, search (alone), query

**Suggestion**:
A song the paste box offers for the words in it.
_Avoid_: Autocomplete, typeahead, hint

**Wait**:
The time between giving boppin a song and getting its bop, the song in the Saved music app, or a refusal.
_Avoid_: Loading, busy state, spinner

**Refusal**:
The answer that says why boppin can't do what was asked, such as make a bop from a paste.
_Avoid_: Error, rejection, failure

**Visitor limit**:
How many pastes, and how many calls for Suggestions, one visitor may make a minute.
_Avoid_: Rate limiter, quota

## The bop page

**Bop page**:
What a short link opens: the song with its link in each music app, on boppin.de or in the boppin app.
_Avoid_: Share page, song page, result page, bop screen

**Live links**:
Real links that reach an open bop page as they are found.
_Avoid_: Live updates, push, stream

**Record**:
boppin's vinyl record, drawn on the first screen and the bop page.
_Avoid_: Vinyl, disc, spinner, logo

**Sleeve**:
The song's cover on the bop page, drawn as the record's sleeve.
_Avoid_: Cover (for the drawing), artwork, album art

**Maker**:
The person who just made or found a bop and lands on its bop page.
_Avoid_: Sender, author, owner

**Receiver**:
Anyone who opens a song they were sent, or a Maker opening their own short link again.
_Avoid_: Recipient, friend, visitor (alone)

**Saved music app**:
The music app that one browser, or the boppin app on one device, is set to open songs in.
_Avoid_: Saved app, remembered service, preferred app, default app

**Auto-open**:
Sending a Receiver straight to the song in their Saved music app instead of showing the bop page.
_Avoid_: Forward, always-open, auto-redirect, skipping

**Preview bot**:
A crawler that fetches a bop page to build a link preview in a chat or social app.
_Avoid_: Crawler, unfurler, scraper

## Finding real links

**Look**:
Asking the music apps about a song, for its details and real links; not the visual look in `libs/look/`.
_Avoid_: Lookup (a single call to one music app), resolve

**Re-check**:
A later look for the real links a bop is still missing.
_Avoid_: Refresh, re-resolve

**Due**:
Said of a bop missing a real link a finder covers, whose last look is long enough ago for a re-check.
_Avoid_: Stale, expired

**Finder**:
One way of finding real links, for one or more music apps.
_Avoid_: Matcher, resolver, provider

**Queued finder**:
A finder asked through a line, after the look's other finders have answered.
_Avoid_: Background finder, async finder

**Line**:
The calls waiting for one rate-limited service, sent no faster than it allows.
_Avoid_: Queue, worker, rate limiter

**Fuzzy match**:
A real link found by comparing title, artist and length instead of the ISRC.
_Avoid_: Soft match, name match

**ISRC source**:
One way of finding a song's ISRC, a recording's international code, when the paste doesn't carry it.
_Avoid_: ISRC provider, ISRC lookup

## The boppin apps

**boppin app**:
boppin's own app on an iPhone or an Android phone.
_Avoid_: The app (alone), App, native app, mobile app, client

**Share entry**:
The boppin tile in a share sheet's app row, which makes a bop and shares its short link on.
_Avoid_: Share extension, share target, action extension

**Share boppin link**:
The Share entry's twin in a share sheet's action list.
_Avoid_: Share action, link action, action extension

**Open in boppin**:
The share sheet entry that opens the shared song's bop page in the boppin app.
_Avoid_: Open action, app action, action extension

**Open in my music app**:
The share sheet entry that opens the shared song in the Saved music app.
_Avoid_: Open action, receive action

**Catching**:
Taking a music app's song link that the phone opens, and opening the song in the Saved music app instead.
_Avoid_: Hijacking, redirecting, intercepting, deep link

**Claimed link**:
A short link that the phone opens in the boppin app instead of the browser.
_Avoid_: Deep link, universal link, app link

**Share card**:
boppin's own small card over the app a song came from, shown for the wait and its refusal.
_Avoid_: Share screen, share sheet (for boppin's own card), popup

**Second share sheet**:
The system share sheet that follows the Share card, holding the short link.
_Avoid_: Re-share sheet, hand-off sheet

**First-open slides**:
The slides the boppin app shows once, on its first open.
_Avoid_: Onboarding, tutorial, welcome screens

**Next time?**:
The boppin app's one-time question whether to save the music app just opened.
_Avoid_: Save offer (boppin.de's banner), prompt
