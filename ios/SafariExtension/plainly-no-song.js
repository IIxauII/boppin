// Written by `mise run //libs/catalog:marks` from libs/paste/src/plainly-no-song.ts: a change goes there.
"use strict";
var boppinPaste = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/plainly-no-song.ts
  var plainly_no_song_exports = {};
  __export(plainly_no_song_exports, {
    plainlyNoSong: () => plainlyNoSong
  });

  // src/any-case.ts
  function anyCase(pattern) {
    if (pattern.ignoreCase) throw new Error("anyCase pattern must not set the i flag");
    const parts = pattern.source.split(/(\\.|\[(?:\\.|[^\]\\])*\]|[A-Za-z])/u);
    const source = parts.map(
      (part) => /^[A-Za-z]$/u.test(part) ? `[${part.toLowerCase()}${part.toUpperCase()}]` : part
    );
    return new RegExp(source.join(""), pattern.flags);
  }

  // src/link-url.ts
  function linkUrl(url) {
    return {
      host: url.hostname.toLowerCase(),
      segments: url.pathname.split("/").filter((segment) => segment.length > 0),
      url
    };
  }
  var LINK_PATTERN = anyCase(/(?:^|[\s([<{"'])(https?:\/\/[^\s<>"']+)/u);

  // src/keys-of.ts
  function keysOf(table2) {
    const isKey = (key) => Object.hasOwn(table2, key);
    return Object.keys(table2).filter((key) => isKey(key));
  }

  // src/music-apps/apple.ts
  var HOSTS = /* @__PURE__ */ new Set(["music.apple.com", "geo.music.apple.com", "embed.music.apple.com", "itunes.apple.com"]);
  var SHORT_HOSTS = /* @__PURE__ */ new Set(["apple.co", "www.apple.co"]);
  var OTHER_PAGES = /* @__PURE__ */ new Set(["playlist", "artist", "station", "music-video"]);
  var APPLE_ID = /^(?:id)?(\d{1,20})$/u;
  var TRACK_PARAM = /^\d{1,20}(?=\?|$)/u;
  var appleLinks = {
    read({ host, segments, url }) {
      if (SHORT_HOSTS.has(host))
        return segments.length > 0 ? { kind: "short", url: `https://apple.co/${segments.join("/")}` } : { kind: "no-path" };
      if (!HOSTS.has(host)) return null;
      const [first = ""] = segments;
      const storefront = /^[A-Za-z]{2}$/u.test(first) ? first.toLowerCase() : null;
      const rest = storefront === null ? segments : segments.slice(1);
      const type = rest[0];
      const last = rest.at(-1);
      const lastId = (rest.length === 2 || rest.length === 3) && last !== void 0 ? APPLE_ID.exec(last)?.[1] : void 0;
      if (type === "album" && lastId !== void 0) {
        const track = TRACK_PARAM.exec(url.searchParams.get("i") ?? "")?.[0];
        return track === void 0 ? { kind: "other-page" } : { kind: "track", id: track, storefront };
      }
      if (type === "song" && lastId !== void 0) return { kind: "track", id: lastId, storefront };
      return type !== void 0 && OTHER_PAGES.has(type) ? { kind: "other-page" } : { kind: "no-song" };
    },
    canonical: (id) => `https://music.apple.com/song/${id}`,
    // Empty, not left out: apple.co's one redirect has to land on the song itself.
    shortLinks: {}
  };

  // src/music-apps/audiomack.ts
  var HOSTS2 = /* @__PURE__ */ new Set(["audiomack.com", "www.audiomack.com"]);
  var SLUG = /^[\w.-]+$/u;
  function song(segments) {
    const [first, second, third, ...more] = segments[0] === "embed" ? segments.slice(1) : segments;
    if (first === void 0 || second === void 0 || third === void 0 || more.length > 0) return null;
    const pair = second === "song" ? [first, third] : first === "song" ? [second, third] : null;
    return pair !== null && pair.every((part) => SLUG.test(part)) ? pair : null;
  }
  var audiomackLinks = {
    read({ host, segments }) {
      if (!HOSTS2.has(host)) return null;
      const pair = song(segments);
      if (pair !== null) return { kind: "track", id: pair.join("/").toLowerCase() };
      return segments.length === 1 || segments.some((segment) => segment === "album" || segment === "playlist") ? { kind: "other-page" } : { kind: "no-song" };
    },
    canonical: (id) => `https://audiomack.com/${id.replace("/", "/song/")}`
  };

  // ../catalog/src/catalog.ts
  var q = encodeURIComponent;
  var CATALOG = [
    {
      id: "spotify",
      name: "Spotify",
      searchUrl: (query) => `https://open.spotify.com/search/${q(query)}`,
      linkHosts: ["open.spotify.com"],
      artworkHosts: ["*.scdn.co", "*.spotifycdn.com"]
    },
    {
      id: "apple",
      name: "Apple Music",
      searchUrl: (query) => `https://music.apple.com/de/search?term=${q(query)}`,
      linkHosts: ["music.apple.com", "geo.music.apple.com"],
      artworkHosts: ["*.mzstatic.com"]
    },
    {
      id: "deezer",
      name: "Deezer",
      searchUrl: (query) => `https://www.deezer.com/search/${q(query)}`,
      linkHosts: ["deezer.com", "www.deezer.com"],
      artworkHosts: ["*.dzcdn.net"]
    },
    {
      id: "youtube",
      name: "YouTube Music",
      searchUrl: (query) => `https://music.youtube.com/search?q=${q(query)}`,
      linkHosts: ["music.youtube.com"]
    },
    {
      id: "tidal",
      name: "Tidal",
      searchUrl: (query) => `https://tidal.com/search?q=${q(query)}`,
      linkHosts: ["tidal.com"]
    },
    {
      id: "amazon",
      name: "Amazon Music",
      searchUrl: (query) => `https://music.amazon.de/search/${q(query)}`,
      linkHosts: ["music.amazon.com"]
    },
    {
      id: "soundcloud",
      name: "SoundCloud",
      searchUrl: (query) => `https://soundcloud.com/search/sounds?q=${q(query)}`,
      linkHosts: ["soundcloud.com"]
    },
    {
      id: "qobuz",
      name: "Qobuz",
      // The player's search (play.qobuz.com) shows nothing without a login.
      searchUrl: (query) => `https://www.qobuz.com/de-de/search/tracks/${q(query)}`,
      linkHosts: ["open.qobuz.com"]
    },
    {
      id: "audiomack",
      name: "Audiomack",
      searchUrl: (query) => `https://audiomack.com/search?q=${q(query)}`,
      linkHosts: ["audiomack.com"],
      artworkHosts: ["i.audiomack.com"]
    },
    {
      id: "qqmusic",
      name: "QQ Music",
      searchUrl: (query) => `https://y.qq.com/n/ryqq_v2/search?w=${q(query)}&t=song`,
      linkHosts: ["y.qq.com", "i.y.qq.com"],
      artworkHosts: ["y.gtimg.cn"]
    },
    {
      id: "bandcamp",
      name: "Bandcamp",
      searchUrl: (query) => `https://bandcamp.com/search?q=${q(query)}&item_type=t`,
      linkHosts: ["*.bandcamp.com"],
      artworkHosts: ["*.bcbits.com"]
    }
  ];
  var BY_ID = new Map(CATALOG.map((musicApp) => [musicApp.id, musicApp]));
  function hasSubdomain(host, suffix) {
    return host.length > suffix.length && host.endsWith(suffix) && !host.startsWith(".") && !host.includes("..");
  }
  var ANY_MUSIC_APP_ARTWORK = CATALOG.flatMap((musicApp) => musicApp.artworkHosts ?? []);
  var ARTWORK_SOURCES = ANY_MUSIC_APP_ARTWORK.map((host) => `https://${host}`);

  // src/music-apps/bandcamp.ts
  var ARTIST_HOST = /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)\.bandcamp\.com$/u;
  var SLUG2 = /^[A-Za-z0-9_-]+$/u;
  function bandcampArtistHost(host) {
    const matched = ARTIST_HOST.exec(host)?.[1];
    return matched !== void 0 && matched !== "www" ? matched : null;
  }
  var bandcampLinks = {
    read({ host, segments }) {
      if (host !== "bandcamp.com" && !hasSubdomain(host, ".bandcamp.com")) return null;
      const artist = bandcampArtistHost(host) ?? void 0;
      const [type, slug, ...rest] = segments;
      if (artist !== void 0 && type === "track" && slug !== void 0 && SLUG2.test(slug) && rest.length === 0) {
        return { kind: "track", id: `${artist}/${slug.toLowerCase()}` };
      }
      return artist !== void 0 && type === "album" ? { kind: "other-page" } : { kind: "no-song" };
    },
    canonical(id) {
      const [artist, slug] = id.split("/");
      return `https://${artist}.bandcamp.com/track/${slug}`;
    }
  };

  // src/music-apps/deezer.ts
  var HOSTS3 = /* @__PURE__ */ new Set(["deezer.com", "www.deezer.com"]);
  var SHORT_HOSTS2 = /* @__PURE__ */ new Set(["deezer.page.link", "dzr.page.link", "link.deezer.com"]);
  var OTHER_PAGES2 = /* @__PURE__ */ new Set(["album", "playlist", "artist", "show", "episode"]);
  var deezerLinks = {
    read({ host, segments }) {
      if (SHORT_HOSTS2.has(host))
        return segments.length > 0 ? { kind: "short", url: `https://${host}/${segments.join("/")}` } : { kind: "no-path" };
      if (!HOSTS3.has(host)) return null;
      const rest = segments[0] !== void 0 && /^[A-Za-z]{2}$/u.test(segments[0]) ? segments.slice(1) : segments;
      const [type, id] = rest;
      if (rest.length === 2 && type === "track" && id !== void 0 && /^\d{1,20}$/u.test(id))
        return { kind: "track", id };
      return type !== void 0 && OTHER_PAGES2.has(type) ? { kind: "other-page" } : { kind: "no-song" };
    },
    canonical: (id) => `https://www.deezer.com/track/${id}`,
    shortLinks: {
      hops: /^(deezer\.page\.link|dzr\.page\.link|link\.deezer\.com|(www\.)?deezer\.com)$/u,
      page: {
        hosts: /^(deezer\.page\.link|dzr\.page\.link|link\.deezer\.com)$/u,
        trackUrl: /https:\/\/(?:www\.)?deezer\.com\/(?:[A-Za-z]{2}\/)?track\/\d{1,20}(?!\d)/u
      }
    }
  };

  // src/music-apps/qqmusic.ts
  var HOSTS4 = /* @__PURE__ */ new Set(["y.qq.com", "i.y.qq.com"]);
  var OTHER_PAGES3 = /* @__PURE__ */ new Set(["albumDetail", "singer", "playlist", "mv"]);
  function isQqMusicMid(value) {
    return /^[0-9A-Za-z]{14}$/u.test(value);
  }
  function midIn({ host, segments, url }) {
    if (host === "i.y.qq.com") return segments.join("/") === "v8/playsong.html" ? url.searchParams.get("songmid") : null;
    const [prefix, site, type, mid] = segments;
    return segments.length === 4 && prefix === "n" && (site === "ryqq_v2" || site === "ryqq") && type === "songDetail" ? mid ?? null : null;
  }
  var qqMusicLinks = {
    read(link) {
      if (!HOSTS4.has(link.host)) return null;
      const mid = midIn(link);
      if (mid !== null && isQqMusicMid(mid)) return { kind: "track", id: mid };
      const { segments } = link;
      return segments[0] === "n" && segments[2] !== void 0 && OTHER_PAGES3.has(segments[2]) ? { kind: "other-page" } : { kind: "no-song" };
    },
    canonical: (mid) => `https://y.qq.com/n/ryqq_v2/songDetail/${mid}`
  };

  // src/music-apps/spotify.ts
  var HOSTS5 = /* @__PURE__ */ new Set(["open.spotify.com", "play.spotify.com"]);
  var SHORT_HOSTS3 = /* @__PURE__ */ new Set(["spotify.link", "spotify.app.link"]);
  var OTHER_PAGES4 = /* @__PURE__ */ new Set(["album", "playlist", "artist", "episode", "show", "user", "audiobook"]);
  var LANGUAGE_SEGMENT = anyCase(/^intl-[A-Za-z-]+$/u);
  var TRACK_ID = /^[0-9A-Za-z]{22}$/u;
  var SPOTIFY_URI = anyCase(/^spotify:([A-Za-z]+):(.*)$/u);
  function stripLeadingPrefixes(segments) {
    let index = 0;
    let seenLanguage = false;
    let seenEmbed = false;
    while (index < segments.length) {
      const segment = segments[index];
      if (segment === void 0) break;
      if (!seenLanguage && LANGUAGE_SEGMENT.test(segment)) {
        seenLanguage = true;
        index += 1;
      } else if (!seenEmbed && segment === "embed") {
        seenEmbed = true;
        index += 1;
      } else {
        break;
      }
    }
    return index === 0 ? segments : segments.slice(index);
  }
  var spotifyLinks = {
    read({ host, segments }) {
      if (SHORT_HOSTS3.has(host))
        return segments.length > 0 ? { kind: "short", url: `https://${host}/${segments.join("/")}` } : { kind: "no-path" };
      if (!HOSTS5.has(host)) return null;
      const rest = stripLeadingPrefixes(segments);
      const [type, id] = rest;
      if (rest.length === 2 && type === "track" && id !== void 0 && TRACK_ID.test(id)) return { kind: "track", id };
      return type !== void 0 && OTHER_PAGES4.has(type) ? { kind: "other-page" } : { kind: "no-song" };
    },
    readUri(text) {
      const match = SPOTIFY_URI.exec(text);
      if (match === null) return null;
      const [, rawType, id] = match;
      const type = rawType?.toLowerCase();
      if (type === "track") return id !== void 0 && TRACK_ID.test(id) ? { kind: "track", id } : { kind: "no-song" };
      return type !== void 0 && OTHER_PAGES4.has(type) ? { kind: "other-page" } : { kind: "no-song" };
    },
    canonical: (id) => `https://open.spotify.com/track/${id}`,
    shortLinks: {
      hops: /^(spotify\.link|spotify\.app\.link|open\.spotify\.com)$/u,
      page: {
        hosts: /^(spotify\.link|spotify\.app\.link)$/u,
        trackUrl: anyCase(/https:\/\/open\.spotify\.com\/(?:intl-[A-Za-z-]+\/)?track\/[0-9A-Za-z]{22}(?![0-9A-Za-z])/u)
      }
    }
  };

  // src/music-apps/tidal.ts
  var HOSTS6 = /* @__PURE__ */ new Set(["tidal.com", "www.tidal.com", "listen.tidal.com"]);
  var OTHER_PAGES5 = /* @__PURE__ */ new Set(["album", "playlist", "artist", "mix", "video"]);
  function trackId(segments) {
    let rest = segments;
    if (rest[0] === "album" && rest[2] === "track") rest = rest.slice(2);
    if (rest.at(-1) === "u") rest = rest.slice(0, -1);
    const [type, id, ...more] = rest;
    return type === "track" && id !== void 0 && /^\d{1,20}$/u.test(id) && more.length === 0 ? id : null;
  }
  var tidalLinks = {
    read({ host, segments }) {
      const known = HOSTS6.has(host);
      if (!known && !hasSubdomain(host, ".tidal.com")) return null;
      const rest = segments[0] === "browse" ? segments.slice(1) : segments;
      const id = known ? trackId(rest) : null;
      if (id !== null) return { kind: "track", id };
      return known && rest[0] !== void 0 && OTHER_PAGES5.has(rest[0]) ? { kind: "other-page" } : { kind: "no-song" };
    },
    canonical: (id) => `https://tidal.com/track/${id}`
  };

  // src/music-apps/youtube.ts
  var WATCH_HOSTS = /* @__PURE__ */ new Set(["music.youtube.com", "youtube.com", "www.youtube.com", "m.youtube.com"]);
  var OTHER_PAGES6 = /* @__PURE__ */ new Set(["playlist", "browse", "channel"]);
  var VIDEO_ID = /^[A-Za-z0-9_-]{11}$/u;
  function videoIdIn({ host, segments, url }) {
    if (host === "youtu.be") return segments.length === 1 ? segments[0] ?? null : null;
    return WATCH_HOSTS.has(host) && segments.join("/") === "watch" ? url.searchParams.get("v") : null;
  }
  var youTubeLinks = {
    read(link) {
      const { host, segments } = link;
      if (host !== "youtu.be" && host !== "youtube.com" && !hasSubdomain(host, ".youtube.com")) return null;
      const id = videoIdIn(link);
      if (id !== null && VIDEO_ID.test(id)) return { kind: "track", id };
      return host !== "youtu.be" && (segments[0]?.startsWith("@") === true || OTHER_PAGES6.has(segments[0] ?? "")) ? { kind: "other-page" } : { kind: "no-song" };
    },
    /** The Catalog's music app is YouTube Music, so a youtube.com or youtu.be paste becomes its link too. */
    canonical: (id) => `https://music.youtube.com/watch?v=${id}`
  };

  // src/source-music-app-links.ts
  function table(entries) {
    return entries;
  }
  var LINKS = table({
    spotify: spotifyLinks,
    apple: appleLinks,
    deezer: deezerLinks,
    tidal: tidalLinks,
    audiomack: audiomackLinks,
    qqmusic: qqMusicLinks,
    bandcamp: bandcampLinks,
    youtube: youTubeLinks
  });
  var SOURCE_MUSIC_APP_LINKS = LINKS;
  var SOURCE_MUSIC_APP_IDS = keysOf(LINKS);

  // src/target-only.ts
  var TARGET_ONLY = [
    [
      /(^|\.)amazon\.(?:com|de|co\.uk|co\.jp|fr|it|es|ca|com\.au|com\.br|com\.mx|in|nl|pl|se|sg|ae|sa|eg|com\.tr|com\.be)$/u,
      "Amazon Music"
    ],
    [/(^|\.)soundcloud\.com$/u, "SoundCloud"],
    [/(^|\.)qobuz\.com$/u, "Qobuz"]
  ];
  function targetOnlyMusicApp(host) {
    return TARGET_ONLY.find(([pattern]) => pattern.test(host))?.[1] ?? null;
  }

  // src/plainly-no-song.ts
  var ONE_LANGUAGES_FRONT_PAGE = /^(?:intl-)?[a-z]{2}(?:-[a-z]{2})?$/iu;
  function plainlyNoSong(address) {
    if (!URL.canParse(address)) return false;
    const { segments, ...link } = linkUrl(new URL(address));
    const [first] = segments;
    if (first === void 0 || targetOnlyMusicApp(link.host) !== null) return true;
    const kinds = SOURCE_MUSIC_APP_IDS.map((id) => SOURCE_MUSIC_APP_LINKS[id].read({ ...link, segments })?.kind);
    if (!kinds.includes("no-song")) return kinds.includes("other-page");
    return segments.includes("search") || segments.length === 1 && ONE_LANGUAGES_FRONT_PAGE.test(first);
  }
  return __toCommonJS(plainly_no_song_exports);
})();
