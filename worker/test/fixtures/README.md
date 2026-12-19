# Recorded responses

Real responses from each service, recorded 2026-11-11 with
`curl -A 'boppin/1.0 (+https://boppin.de)'`. Tests read these instead of the network.

| File | Recorded from |
|---|---|
| `spotify-track.html` | `https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC` |
| `spotify-embed.html` | `https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC` (2026-11-25, with `Accept-Language: en`) |
| `spotify-embed-two-artists.html` | `https://open.spotify.com/embed/track/4wCmqSrbyCgxEXROQE6vtV` (same) |
| `spotify-embed-notfound.html` | `https://open.spotify.com/embed/track/0000000000000000000000` (same; answered `200`) |
| `deezer-track.json` | `https://api.deezer.com/track/14408104` |
| `deezer-isrc.json` | `https://api.deezer.com/track/isrc:GBARL0600786` |
| `deezer-isrc-unreadable.json` | `https://api.deezer.com/track/isrc:GBARL9300135` |
| `deezer-notfound.json` | `https://api.deezer.com/track/99999999999999` |
| `deezer-search.json` | `https://api.deezer.com/search?q=Rick Astley Never Gonna Give You Up&limit=10` |
| `itunes-search.json` | `https://itunes.apple.com/search?term=Rick Astley Never Gonna Give You Up&entity=song&country=de&limit=10` |
| `itunes-lookup.json` | `https://itunes.apple.com/lookup?id=1559885421&country=de&entity=song` |
| `itunes-429.txt` | body of the `429` the iTunes API sends to a Cloudflare egress address |
| `apple-song.html` | `https://music.apple.com/de/song/1559523359` |
| `apple-search.html` | `https://music.apple.com/de/search?term=Rick Astley Never Gonna Give You Up` |
| `musicbrainz-isrc.json` | `https://musicbrainz.org/ws/2/isrc/GBARL0600786?inc=url-rels&fmt=json` (2026-11-25, see below) |
| `audiomack-oembed.json` | `https://creators.audiomack.com/oembed?format=json&url=https://audiomack.com/burna-boy/song/last-last` (2026-11-25; an alias slug, answered with the song's own `url`) |
| `audiomack-oembed-notfound.html` | `https://creators.audiomack.com/oembed?format=json&url=https://audiomack.com/burna-boy/song/no-such-song-xyz` (same day; answered `404`) |
| `deezer-search-last-last.json` | `https://api.deezer.com/search?q=Burna Boy Last Last&limit=15` (same day) |
| `deezer-search-blinding-lights.json` | `https://api.deezer.com/search?q=The Weeknd Blinding Lights&limit=15` (2026-11-25) |
| `qqmusic-detail.json` | QQ Music's song detail call for `000th8ka2NdnID` (2026-11-25, see below) |
| `qqmusic-detail-two-singers.json` | the same for `001JITda3sTVCc` |
| `qqmusic-detail-notfound.json` | the same for `0000000000000X`, a mid no song has |
| `qqmusic-detail-rick.json` | the same for `001jFNKT0iDQH1`, Rick Astley's "Never Gonna Give You Up" |
| `qqmusic-search-blinding-lights.json` | QQ Music's suggestion search for `The Weeknd Blinding Lights` (2026-11-25, see below) |
| `qqmusic-search-two-singers.json` | the same for `Gotye, Kimbra Somebody That I Used to Know` |
| `qqmusic-search-rick.json` | the same for `Rick Astley Never Gonna Give You Up` |
| `qqmusic-search-none.json` | the same for `Zzqxv Nonexistent Wombatsong 4711`, which finds no song |
| `deezer-isrc-be-sweet.json` | `https://api.deezer.com/track/isrc:USJ5G2022502` (2026-11-25) |
| `deezer-search-sweden.json` | `https://api.deezer.com/search?q=C418 Sweden&limit=15` (2026-11-25) |
| `bandcamp-challenge.html` | `https://michellezauner.bandcamp.com/track/be-sweet` (2026-11-25, from the build machine, which Bandcamp answers with this page) |
| `bandcamp-track.html` | `https://michellezauner.bandcamp.com/track/be-sweet` (2026-11-25, from another address) |
| `bandcamp-track-no-isrc.html` | `https://c418.bandcamp.com/track/sweden` (2026-11-25, from another address) |
| `bandcamp-search-be-sweet.json` | Bandcamp's search for `Japanese Breakfast Be Sweet` (2026-11-25, see below) |
| `bandcamp-search-sweden.json` | the same for `C418 Sweden`: the official track is the 14th of 39 hits |
| `bandcamp-search-none.json` | the same for a made-up artist and title: no hits |
| `musicbrainz-search-gotye.json` | `https://musicbrainz.org/ws/2/recording?query=recording:"Somebody That I Used To Know" AND artist:"Gotye" AND dur:[242000 TO 248000]&fmt=json&limit=25` (2026-11-25) |
| `deezer-isrc-gotye.json` | `https://api.deezer.com/track/isrc:AUZS21100040` (2026-11-25) |
| `deezer-isrc-gotye-gb.json` | `https://api.deezer.com/track/isrc:GBUM71111004` (same day) |
| `deezer-isrc-kreesha.json` | `https://api.deezer.com/track/isrc:CAEZ11200024`: Kreesha Turner's song, an ISRC MusicBrainz lists for Gotye's (same day) |
| `deezer-search-none.json` | `https://api.deezer.com/search?q=Zzqxv Nonexistent Wombatsong 4711&limit=15` (same day): no hits |
| `youtube-oembed-rick-topic.json` | `https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=-aIiQj79b6Q` (2026-11-26): "Never Gonna Give You Up" on the channel "Rick Astley - Topic" |
| `youtube-oembed-bbc.json` | the same for `XGxIE1hr0w4`, a BBC clip of a live performance: not a song the ISRC sources find |
| `youtube-oembed-notfound.txt` | the same for `zzzzzzzzzz0`, an ID no video has (answered `404`; the made-up `aaaaaaaaaaa` answered `400 Bad Request`) |
| `deezer-search-bbc.json` | `https://api.deezer.com/search?q=BBC Never Gonna Give You Up \| Rick Astley Rocks New Year's Eve - BBC&limit=15` (same day): no hits |
| `deezer-songs-hallelujah-jeff-buckley.json` | `https://api.deezer.com/search?q=hallelujah jeff buckley&limit=25` (2026-11-26): two of the first ten songs are "Hallelujah" by Jeff Buckley, on Grace and on You and I. The suggestion tests answer five of its hits. |
| `deezer-songs-never-gonna-give-you-up.json` | `https://api.deezer.com/search?q=never gonna give you up&limit=25` (same day). The suggestion tests answer its first five hits. |
| `deezer-suggest-blinding-lig.json` | `https://api.deezer.com/search?q=blinding lig&limit=5` (same day): a suggestion call for half-typed words, The Weeknd's song first |
| `deezer-track-blinding-lights.json` | `https://api.deezer.com/track/908604612` (same day) |
| `deezer-track-blade-runner-blues.json` | `https://api.deezer.com/track/691099` (2026-12-08): "Blade Runner Blues" by Vangelis, the store listing's song |
| `itunes-search-blade-runner-blues.json` | `https://itunes.apple.com/search?term=Vangelis Blade Runner Blues&entity=song&country=de&limit=15` (same day) |
| `deezer-suggest-vangelis-blade.json` | `https://api.deezer.com/search?q=vangelis blade&limit=5` (same day): the store listing's Song search, "Blade Runner Blues" first and Vangelis in every hit |

The QQ Music detail recordings are the answers to `https://u.y.qq.com/cgi-bin/musicu.fcg?data=<the URL-encoded JSON>`,
with the JSON `{"songinfo":{"module":"music.pf_song_detail_svr","method":"get_song_detail_yqq","param":{"song_mid":"<mid>"}}}`.
The search recordings are the answers to `https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg?key=<the URL-encoded words>&format=json`.
They are unedited. The one for a missing song answers `200` with `songinfo.code` `404`.

Edits made to the recordings:

- `spotify-track.html` and `apple-song.html` are cut after `</head>`; the adapters stop reading there.
- The `spotify-embed*.html` pages: the anonymous access token, the client and correlation IDs and
  the Sentry trace values are replaced by `REMOVED`, in the data script, the `<head>` and one link.
- `apple-song.html`: the lyrics text inside the JSON-LD block is replaced by a placeholder.
- `apple-search.html`: of the embedded `serialized-server-data`, the top and song sections are
  kept in full, the other sections are kept with their `items` emptied, and the player action
  fields (`segue`, `playAction`, …) are removed. The full page is about 700 kB.
- Deezer track files: `track_token` is removed.
- The `bandcamp-track*.html` pages are cut after the first JSON-LD block's `</script>`, about 36 kB
  in; the adapter stops reading there. The rest of the page (about 330 kB, `data-tralbum` from
  59 kB in) carries the fetching address's country. Of the JSON-LD block, the fans (`sponsor`) and
  their comments are removed, and the email addresses in the artist's description are replaced by
  `REMOVED`.

`musicbrainz-isrc.json` is recorded unedited from live MusicBrainz on 2026-11-25. It carries more
than one link for YouTube, Spotify and Apple Music; the finder takes each App's first.

The four `tidal-*.json` files are written by hand, in the shape of TIDAL's OpenAPI spec
(v1.10.267; `tidal-track.json`, the answer to `tracks/<id>?countryCode=DE&include=artists`, from
v1.10.269) and of the answers #88 measured: the token endpoint's `expires_in: 14400`, one ISRC
answering with several tracks, each with its own `TIDAL_SHARING` link and a `popularity` far
higher for the original, and a track's `duration` in ISO 8601. No TIDAL credentials were on the
build machine. The track and artist IDs and the token are made up. Replace them with recordings
when they can be made.

`tidal-search-gotye.json` and `tidal-search-adele.json` are written by hand the same way, in the
shape of `GET /searchResults?filter[query]=…&countryCode=DE&include=tracks,tracks.artists`
(v1.10.269): one `searchResults` resource whose `tracks` relationship gives the hits in order, the
tracks and their artists in `included`. Hit #1 is what #88 measured for its two queries: track
`13467719` with `AUZS21100040` for Gotye's song, `GBBKS1000335` for Adele's. Every other hit (a
remix named in `version`, a cover by another artist), its ISRC and the remaining IDs are made up.

`innertube-search-rick.json` is recorded unedited on 2026-11-25: InnerTube's
answer to the YouTube Music finder's fallback search for "Rick Astley Never Gonna Give You Up"
(`POST https://music.youtube.com/youtubei/v1/search?prettyPrint=false`, `WEB_REMIX`
`1.20261122.17.00`, `hl` `en`, `gl` `DE`, the Songs filter). Its first song is the art track
`lYBUbBu4W08`, 3:34. `innertube-search-none.json` is the same request, recorded unedited on
2026-11-26, for a query of two made-up quoted words: the "No results" message InnerTube answers in
place of the song shelf.

`youtube-key-invalid.json` is recorded unedited on 2026-11-25: the `400` the YouTube Data API's
`search` answered for a made-up key sent in the `X-goog-api-key` header.

`youtube-search-rick.json`, `youtube-videos-rick.json`, `youtube-search-none.json` and
`youtube-quota-exceeded.json` are written by hand, in the shape of the Data API's `search.list`
and `videos.list` references and of the error above, with the reason `quotaExceeded` (`403`)
from its error list. No API key was on the build machine. `dQw4w9WgXcQ` is the real official
video; the Topic video IDs, channel IDs and etags are made up. Replace them with recordings when
they can be made.

`youtube-videos-rick-topic.json`, `youtube-videos-bbc.json` and `youtube-videos-none.json` are
written by hand the same way, as `videos.list?part=contentDetails&id=<id>` answers for the two
recorded oEmbed videos and for an ID that lists no video. The video IDs are real; the lengths
(3:33 and 3:41) and the etags are not measured: the watch pages that show the length answered the
build machine with a bot check.

The Bandcamp search recordings are the answers to `POST https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic`
with `Content-Type: application/json` and the body
`{"search_text":"<artist> <title>","search_filter":"t","full_page":false,"fan_id":null}`, from the
build machine, which the search answers without a challenge. They are unedited.

Bandcamp answers the build machine's address with a client challenge (`bandcamp-challenge.html`)
for every track page, so the two track pages were fetched from another address.

The Spotify and Deezer short-link responses in `test/http/short-links.test.ts` are written by hand from
the services' documented behaviour; no real short link was available to record.

The `apple.co` redirects there are real, recorded 2026-11-24. Only the status and the `Location`
were kept:

| Short link | Status | `Location` |
|---|---|---|
| `https://apple.co/sagharbor` | 302 | `https://geo.music.apple.com/us/album/sag-harbor/6781030197?i=6781030199?app=music&ls=1&itscg=80005&itsct=sng_tyler_sagharbor_062426` |
| `https://apple.co/thatguy` | 302 | `https://music.apple.com/us/album/that-guy-single/6781040566?app=music&ls=1&itscg=80005&itsct=sng_tyler_thatguy_062426` |
| `https://apple.co/47OzHUx` | 301 | `https://geo.music.apple.com/subscribe?at=1010l3afu&ct=How+much+is+apple+music+article&itscg=30200&itsct=toolbox_linkbuilder&ls=1&app=music` |

`https://www.apple.co/sagharbor` answered the same 302 with the same `Location`.

The second `?` in the first `Location` is Apple's, not a typo here: `parseLink` reads the song ID
up to it.

`deezer-quota.json` is written by hand too: boppin has never been refused by Deezer, so there is
nothing to record. Its type `Exception` and code `4` are the `QUOTA` row of Deezer's API errors
page (`https://developers.deezer.com/api/errors`, read 2026-11-26; it needs a Deezer login). The
shape and the `200` it comes with are those of the recorded `deezer-notfound.json`. The page gives
no message, so "Quota limit exceeded" is a guess: tests match on the code, not the message.
