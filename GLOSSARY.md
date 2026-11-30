# boppin

boppin turns a song link from one music app into a short link that opens the same song in every music app.

## Language

**App**:
A music app a share page links to, such as Spotify or Apple Music.
_Avoid_: Service, provider, platform

**Source app**:
An App a paste is taken from: boppin reads the song's details from it.
_Avoid_: Input provider, origin

**Catalog**:
The list of every App a share page links to, with what boppin knows about each: its name, its search link, and the hosts its real links and cover art may be on. The order a share page shows the Apps in is not the Catalog's: it depends on the visitor's country and their Saved app.
_Avoid_: Catalogue, provider list

**Bop**:
One song as boppin knows it: what a short link points at, holding a link to the song in each app. Pastes of the same recording, from any app, end up in the same bop.
_Avoid_: Share, recording, result

**Bop's object**:
The one place a bop is kept: a Durable Object of its own, named by the bop's share ID, holding the song's details and its real links.
_Avoid_: Bop home, bop record, bop row

**Index**:
The ways in to a bop, kept in D1: which bop an ISRC, an app's track or a pasted link leads to. It holds no details and no links.
_Avoid_: Lookup table, mapping

**Real link**:
A link in a bop that opens the song itself in an app. Once found, it is never replaced.
_Avoid_: Match, direct link

**Search link**:
A link in a bop that opens an app's search for the song, standing in until a real link is found.
_Avoid_: Fallback, search (alone)

**Paste box**:
The one field on the landing page, where a visitor pastes a song link or types a song search. What goes in ends in a bop, or in a message saying why it didn't.
_Avoid_: Search box (an App has one), input, URL field

**Song search**:
Typing or pasting words into the paste box to find a song, in place of a link. Its songs are the Suggestions, and it ends where a pasted link ends: in a bop. It needs the landing page's script: without it the paste box takes links only.
_Avoid_: Freetext search, search (alone), query

**Suggestion**:
One of up to five songs shown under the paste box for the words in it, after a pause in typing or at Enter. They are the only list of songs: picking one (a tap, a click, or Enter on the highlighted one) makes its bop. A link or an ISRC that didn't bop on paste (typed, edited, or a bare host and path only the server can tell from words) gets one row in their place, "Bop this link" or "Bop this ISRC", picked the same way.
_Avoid_: Autocomplete, typeahead, hint

**Visitor limit**:
How many suggestion calls (60) one visitor may make a minute, counted by IP address in each Cloudflare location: a brake on scripts, not a quota. Pasted links have none.
_Avoid_: Rate limiter, quota

**Look**:
Asking the apps about a song: its details from the source app and the real links the finders find. A paste of a new song makes the first look; a re-check is a later one.
_Avoid_: Lookup (a single call to one app), resolve

**Finder**:
One way of finding real links during a look, for one or more Apps. A direct finder asks the App itself; the MusicBrainz finder asks MusicBrainz for links to several Apps.
_Avoid_: Matcher, resolver, provider

**Queued finder**:
A finder asked through a line, once the look's other finders have answered, instead of at once. It may follow another queued finder, and is then asked only for the Apps that one left without a real link. The MusicBrainz, YouTube Music, QQ Music and Bandcamp finders are queued; the YouTube Music finder follows the MusicBrainz one.
_Avoid_: Background finder, async finder

**Fuzzy match**:
A real link found by comparing title, artist and length, not by ISRC. Where an App gives no length, the album is compared in its place.
_Avoid_: Soft match, name match

**ISRC source**:
One way of finding a song's ISRC when the paste doesn't carry one, asked in turn while the paste waits.
_Avoid_: ISRC provider, ISRC lookup

**Switched off**:
Said of a finder, a source app or an ISRC source left out because a secret it needs isn't set. A switched-off finder is not asked and makes no bop due for a re-check; a paste from a switched-off source app is refused.
_Avoid_: Disabled, feature-flagged

**Switch**:
A Worker secret that turns one part of a finder on when it is `on`, such as the YouTube Music finder's InnerTube fallback (`YOUTUBE_INNERTUBE`). Unlike a missing secret, an unset switch never switches the finder off: only that part makes no call.
_Avoid_: Flag, toggle

**Look's parts**:
What a look is run with: the finders, ISRC sources and source apps that are switched on, and the place its bops are kept and found. Wherever a look runs, for a paste or in a line, its parts are put together the same way, so the same finders, ISRC sources and source apps are switched on in each.
_Avoid_: Wiring, dependencies, context

**Isolate's parts**:
What one isolate of the Worker keeps for all its invocations: the iTunes and Deezer gates, the watched fetcher that closes the Deezer gate when Deezer refuses a call, and TIDAL's access with its token. They are built once when the isolate starts, and the song search, the suggestions and the lines are built over them: every call to the network goes through the watched fetcher. Unlike a look's parts, they are not put together again for each look.
_Avoid_: Globals, singletons, app state

**Re-check**:
Looking again, after a wait, for the real links a bop is missing. Only a person starts one, by opening a due bop's share page or pasting a link to its song; a bop nobody opens is never re-checked.
_Avoid_: Refresh, re-resolve

**Due**:
Said of a bop missing a real link for an App some finder covers, whose last look was a day ago, or ten minutes ago if that look failed.
_Avoid_: Stale, expired

**Line**:
The one queue, for all of boppin, of the calls waiting for one rate-limited route, sent no faster and no more often a day than the route allows. The real links it finds go to the bop that waited. A waited call goes ahead of the bops. The MusicBrainz line sends at most one call a second; the YouTube Music line asks 1 s after the last call of the ask before, with at most 100 searches a day; the QQ Music and Bandcamp lines each ask 2 s after the last call of the ask before, two calls an ask.
_Avoid_: Queue, worker, rate limiter

**Waited call**:
A call in a line that a paste waits for: an ISRC source's, when the source shares the line's route. It goes ahead of every waiting bop, since a person waits for it, but comes no sooner after the line's last call than the route allows, and its answer goes back to the paste, not into a bop. Only the MusicBrainz ISRC source makes waited calls.
_Avoid_: Priority call, front-of-line call, synchronous call

**Share page**:
The page behind a bop's short link, showing the song with a link to it in each app. A paste or a picked Suggestion lands on it.
_Avoid_: Song page, result page

**Maker**:
The visitor who has just made or found a bop from the paste box and arrives on its share page. The Maker is never auto-opened, and sees Copy filled. Reloading the page makes them a Receiver.
_Avoid_: Sender, author, owner

**Receiver**:
Anyone else who opens a short link, including the Maker opening it again.
_Avoid_: Recipient, friend, visitor (alone)

**Live links**:
A bop's real links as sent to a share page that is already open, while a look for the bop runs: the ones the bop has, then each new one as it is found. The page puts each in place of that App's search link without a reload.
_Avoid_: Live updates, push, stream

**Saved app**:
The one app a browser has chosen to open boppin links in. It belongs to the browser, not to a person.
_Avoid_: Remembered service, preferred app, default app

**Auto-open**:
Sending a visitor with a saved app straight to the song in that app instead of showing the share page.
_Avoid_: Always-open, auto-redirect, skipping

**Preview bot**:
A crawler that fetches a share page to build a link preview in a chat or social app. It never saves an app and is never auto-opened.
_Avoid_: Crawler, unfurler, scraper
