# boppin

boppin turns a song link from one music app into a short link that opens the same song in every music app.

## Language

**Music app**:
An app for listening to or buying music that a bop page links to, such as Spotify or Apple Music.
_Avoid_: App (alone), service, provider, platform

**Source music app**:
A music app a pasted link, or a link shared to the Share entry or Share boppin link, is taken from: boppin reads the song's details from it.
_Avoid_: Source app, input provider, origin

**Catalog**:
The list of every music app a bop page links to, with what boppin knows about each: its name, its search link, and the hosts its real links and cover art may be on. The order a bop page shows the music apps in is not the Catalog's: it depends on the reader's country and their saved music app.
_Avoid_: Catalogue, provider list

**Bop**:
One song as boppin knows it: what a short link points at, holding a link to the song in each music app. Pastes of the same recording, from any music app, end up in the same bop.
_Avoid_: Share, recording, result

**Bop's object**:
The one place a bop is kept: a Durable Object of its own, named by the bop's share ID, holding the song's details and its real links.
_Avoid_: Bop home, bop record, bop row

**Index**:
The ways in to a bop, kept in D1: which bop an ISRC, a music app's track or a pasted link leads to. It holds no details and no links.
_Avoid_: Lookup table, mapping

**Real link**:
A link in a bop that opens the song itself in a music app. Once found, it is never replaced.
_Avoid_: Match, direct link

**Search link**:
A link in a bop that opens a music app's search for the song, standing in until a real link is found.
_Avoid_: Fallback, search (alone)

**Paste box**:
The one field on the landing page, and on the boppin app's first screen, where someone pastes a song link or types a song search. What goes in ends in a bop, or in a refusal.
_Avoid_: Search box (a music app has one), input, URL field

**Song search**:
Typing or pasting words into the paste box to find a song, in place of a link. Its songs are the Suggestions, and it ends where a pasted link ends: in a bop. It needs the landing page's script: without it the paste box takes links only.
_Avoid_: Freetext search, search (alone), query

**Suggestion**:
One of up to five songs shown by the paste box for the words in it (above it wherever a thumb types, under it on boppin.de's wide page), after a pause in typing or at Enter. They are the only list of songs: picking one (a tap, a click, or Enter on the highlighted one) makes its bop. A link or an ISRC that didn't bop on paste (typed, edited, or a bare host and path only the server can tell from words) gets one row in their place, "Bop this link" or "Bop this ISRC", picked the same way.
_Avoid_: Autocomplete, typeahead, hint

**Refusal**:
The answer to a paste, a picked Suggestion or a link shared to the Share entry or Share boppin link that ends in no bop: why, in the reader's language, and whether trying again can help. A boppin app's call the Worker can't answer is refused too: an address no endpoint answers, "Update boppin" for a version that is ended, or Suggestions asked for too few letters or while the Song search is down. Past a Visitor limit, pastes and Suggestions alike are refused. The app endpoints answer a refusal as a code and its values, and the boppin app holds its text.
_Avoid_: Error, rejection, failure

**Wait**:
The time from a paste, a picked Suggestion, an opened Claimed link or a share until its bop page (or Second share sheet) or its refusal.
_Avoid_: Loading, busy state, spinner

**Visitor limit**:
How many suggestion calls (60) and how many pastes (30, a picked Suggestion among them) one visitor may make a minute, each counted on its own by IP address in each Cloudflare location, the browser's and the boppin app's together: a brake on scripts, not a quota.
_Avoid_: Rate limiter, quota

**Look**:
Asking the music apps about a song: its details from the source music app and the real links the finders find. A paste of a new song makes the first look; a re-check is a later one.
_Avoid_: Lookup (a single call to one music app), resolve

**Finder**:
One way of finding real links during a look, for one or more music apps. A direct finder asks the music app itself; the MusicBrainz finder asks MusicBrainz for links to several music apps.
_Avoid_: Matcher, resolver, provider

**Queued finder**:
A finder asked through a line, once the look's other finders have answered, instead of at once. It may follow another queued finder, and is then asked only for the music apps that one left without a real link. The MusicBrainz, YouTube Music, QQ Music and Bandcamp finders are queued; the YouTube Music finder follows the MusicBrainz one.
_Avoid_: Background finder, async finder

**Fuzzy match**:
A real link found by comparing title, artist and length, not by ISRC. Where a music app gives no length, the album is compared in its place.
_Avoid_: Soft match, name match

**ISRC source**:
One way of finding a song's ISRC when the paste doesn't carry one, asked in turn while the paste waits.
_Avoid_: ISRC provider, ISRC lookup

**Switched off**:
Said of a finder, a source music app or an ISRC source left out because a secret it needs isn't set. A switched-off finder is not asked and makes no bop due for a re-check; a paste from a switched-off source music app is refused.
_Avoid_: Disabled, feature-flagged

**Switch**:
A Worker secret that turns one part of a finder on when it is `on`, such as the YouTube Music finder's InnerTube fallback (`YOUTUBE_INNERTUBE`). Unlike a missing secret, an unset switch never switches the finder off: only that part makes no call.
_Avoid_: Flag, toggle

**Look's parts**:
What a look is run with: the finders, ISRC sources and source music apps that are switched on, and the place its bops are kept and found. Wherever a look runs, for a paste or in a line, its parts are put together the same way, so the same finders, ISRC sources and source music apps are switched on in each.
_Avoid_: Wiring, dependencies, context

**Isolate's parts**:
What one isolate of the Worker keeps for all its invocations: the iTunes and Deezer gates, the watched fetcher that closes the Deezer gate when Deezer refuses a call, and TIDAL's access with its token. They are built once when the isolate starts, and the song search, the suggestions and the lines are built over them: every call to the network goes through the watched fetcher. Unlike a look's parts, they are not put together again for each look.
_Avoid_: Globals, singletons, app state

**Re-check**:
Looking again, some time later, for the real links a bop is missing. Only a person starts one, by opening a due bop's bop page, opening it as a Claimed link in the boppin app, or pasting a link to its song; a bop nobody opens is never re-checked.
_Avoid_: Refresh, re-resolve

**Due**:
Said of a bop missing a real link for a music app some finder covers, whose last look was a day ago, or ten minutes ago if that look failed.
_Avoid_: Stale, expired

**Line**:
The one queue, for all of boppin, of the calls waiting for one rate-limited route, sent no faster and no more often a day than the route allows. The real links it finds go to the bop that waited. A waited call goes ahead of the bops. The MusicBrainz line sends at most one call a second; the YouTube Music line asks 1 s after the last call of the ask before, with at most 100 searches a day; the QQ Music and Bandcamp lines each ask 2 s after the last call of the ask before, two calls an ask.
_Avoid_: Queue, worker, rate limiter

**Waited call**:
A call in a line that a paste waits for: an ISRC source's, when the source shares the line's route. It goes ahead of every waiting bop, since a person waits for it, but comes no sooner after the line's last call than the route allows, and its answer goes back to the paste, not into a bop. Only the MusicBrainz ISRC source makes waited calls.
_Avoid_: Priority call, front-of-line call, synchronous call

**Bop page**:
What a bop's short link opens, showing the song with a link to it in each music app: a page on boppin.de, or the same view in the boppin app. A paste or a picked Suggestion lands on it. Coming back to it while its look for the song's links still runs asks once for the links found meanwhile and listens on for new ones, on boppin.de and in the boppin apps alike. In the boppin apps a link or cover that can't be read costs the whole answer: the bop doesn't open, and the sentence of `musicAppNotAnswering` shows with Try again, while a bop page already open stays as it is and listens on. On boppin.de it offers to save the music app a link was opened in, once, and never while a music app is saved, and "Stop auto-opening" at its foot clears the Saved music app and comes back to it. Its foot has no link to Settings.
_Avoid_: Share page, song page, result page, bop screen

**Record**:
boppin's vinyl record, on the first screen and half out of the sleeve on the bop page.
_Avoid_: Vinyl, disc, spinner, logo

**Sleeve**:
The song's cover on the bop page, drawn as the sleeve the record sits in.
_Avoid_: Cover (for the drawing), artwork, album art

**Maker**:
The person who has just made or found a bop from the paste box and arrives on its bop page. The Maker is never auto-opened, and sees Copy filled. Reloading or opening the page again makes them a Receiver.
_Avoid_: Sender, author, owner

**Receiver**:
Anyone else who opens a short link, including the Maker opening it again.
_Avoid_: Recipient, friend, visitor (alone)

**Live links**:
A bop's real links as sent to a bop page that is already open, while a look for the bop runs: the ones the bop has, then each new one as it is found. The page puts each in place of that music app's search link without a reload.
_Avoid_: Live updates, push, stream

**Saved music app**:
The one music app a browser, or the boppin app on a device, has chosen to open boppin links in. It belongs to that browser, or to the boppin app on that device, not to a person, and neither one sees the other's. Each chooses it, or "Ask each time" for none, under "Open links in" on its Settings page; a browser can also save it from a bop page. One that boppin.de's list of music apps no longer holds counts as "Ask each time" until it is listed again; a boppin app goes by the list it last read, also after a fresh start.
_Avoid_: Saved app, remembered service, preferred app, default app

**Auto-open**:
Sending someone with a saved music app straight to the song in that music app instead of showing the bop page, from boppin.de or from the boppin app.
_Avoid_: Forward, always-open, auto-redirect, skipping

**Preview bot**:
A crawler that fetches a bop page to build a link preview in a chat or social app. It never saves a music app and is never auto-opened.
_Avoid_: Crawler, unfurler, scraper

## The boppin apps

**boppin app**:
boppin's own app on an iPhone or an Android phone. "The boppin apps" means both.
_Avoid_: The app (alone), App, native app, mobile app, client

**Share entry**:
The boppin tile in the app row of a music app's share sheet, and nothing else there: it makes the bop for what was shared and hands its short link on, without opening the rest of the boppin app.
_Avoid_: Share extension, share target, action extension

**Share boppin link**:
An action at the end of the action list of a music app's share sheet, named by its title: it does what the Share entry does, with the same Share card and the same Second share sheet.
_Avoid_: Share action, link action, action extension

**Open in boppin**:
A second way into the boppin app from a music app's share sheet, named by its title: it opens the boppin app, which takes what was shared as a paste and lands on its Bop page, with nothing of boppin's shown on the way. On iOS it is an action at the end of the share sheet's action list; only when iOS doesn't open the boppin app does it show the Share card, saying "Something went wrong" with Close, and a share it can't take, empty or longer than a paste may be, ends it with nothing shown. On Android it is an entry beside the Share entry in the app row, and a share it can't take opens the boppin app as if by itself; from Android 17 the share sheet folds the two under one "boppin" entry that asks which, until one has been used (#388), though the sheet's top row may still list the two apart (#459). How to share names it on both phones.
_Avoid_: Open action, app action, action extension

**Share card**:
The small card of boppin's own that the Share entry and Share boppin link show at the bottom of the screen, over the music app, while the bop is made, or to say why it can't be. Nothing on it says which was tapped. A share with no text, or longer than a paste may be, ends without it. With no answer from boppin.de it shows Try again alone, and it gives up waiting at 10 s, as the first screen does. Open in boppin shows it only on iOS, to say the boppin app didn't open.
_Avoid_: Share screen, share sheet (for boppin's own card), popup

**Second share sheet**:
The system share sheet that takes the Share card's place once the bop is made, holding the short link alone, its header naming the song, with the song's cover for a chat's preview when it comes in time.
_Avoid_: Re-share sheet, hand-off sheet

**First-open slides**:
The two slides the boppin app shows once, on its first open: slide 1, how to share (also opened alone by How to share), and slide 2, "Where should boppin links open?", which sets the saved music app or is left with Not now.
_Avoid_: Onboarding, tutorial, welcome screens

**Next time?**:
The question "Go straight to … next time?", which the boppin app asks a person who left slide 2 with Not now at most once: when they come back from the first music app they opened.
_Avoid_: Save offer (boppin.de's banner), prompt

**Claimed link**:
A bop's short link that a device with the boppin app opens in the boppin app instead of the browser.
_Avoid_: Deep link, universal link, app link
