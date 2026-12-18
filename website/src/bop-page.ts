import { type Country, musicAppName, type MusicAppId } from "@boppin/catalog";
import { inReaderOrder } from "./music-app-order";
import { ASKED_PATH, type BopPageView } from "./saved-music-app";
import { coverRetryScript, coverRulesScript } from "./cover-rules";
import { MEASURES } from "./look";
import { bopPagePath, isRealMatch, type MusicAppLink, type Bop } from "@boppin/bop";
import { bopPageRulesScript } from "./bop-page-rules";
import { saveOfferRulesScript } from "./save-offer-rules";
import { TEXTS, type Language } from "@boppin/texts/website";
import { musicAppIcon } from "./music-app-icons";
import { html, trusted, type SafeHtml } from "./html";
import { privacyLink, RECORD_LABEL, record, SITE_NAME, wordmark, type PageOptions } from "./layout";
import { bopPageMarkdown } from "./markdown-pages";
import { noticeText } from "./notice";
import { pageScript } from "./scripts";
import { BOP_PAGE_HEAD_SCRIPT } from "./record-landing";
import { linksEndpoint, liveEndpoint } from "./endpoints";

// Both marks are always there: a found real link cross-fades the magnifier into the arrow in place.
const END = trusted(
  '<span class="end" aria-hidden="true">' +
    '<svg class="go" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 14 14 6M7 6h7v7"/></svg>' +
    '<svg class="find" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="8.5" cy="8.5" r="5"/><path d="m12.5 12.5 4 4"/></svg>' +
    "</span>",
);

/**
 * A text around a music app's name, split at the name, so markup can go between: in German the
 * name sits mid-sentence ("In Spotify öffnen"). No text holds the NUL that marks the name.
 */
function aroundName(text: (values: { musicApp: string }) => string): readonly [before: string, after: string] {
  const [before = "", after = ""] = text({ musicApp: "\u0000" }).split("\u0000");
  return [before, after];
}

function srOnly(text: string): SafeHtml | "" {
  return text === "" ? "" : html`<span class="sr-only">${text}</span>`;
}

/**
 * `data-save` is the link the save offer's Yes button takes to save this music app. The accessible name
 * is "Open in Spotify" for a real link and "YouTube Music search" for a search link; the page's
 * script writes the same when it swaps a real link in.
 */
function musicAppButton(link: MusicAppLink, saveUrl: string, language: Language): SafeHtml {
  const name = musicAppName(link.musicApp);
  const real = isRealMatch(link.match);
  const [before, after] = aroundName(real ? TEXTS[language].openIn : TEXTS[language].searchIn);
  return html`<a class="music-app music-app-${link.musicApp}${real ? "" : " is-search"}" href="${link.url}" target="_blank" rel="noopener" data-music-app="${link.musicApp}" data-name="${name}" data-save="${saveUrl}">${musicAppIcon(link.musicApp)}<span class="name">${srOnly(before)}${name}${srOnly(after)}</span>${END}</a>`;
}

// The record's label is the same cover image, so it costs no second download. The sleeve draws a record
// behind its cover, which shows while the cover loads and where it fails (../libs/bop/cases/covers.json).
function artwork(bop: Bop, shortLink: string, language: Language): SafeHtml {
  const { recording } = bop;
  const texts = TEXTS[language];
  // Where the click's "Copied" shows (flash() in scripts.ts), read out by screen readers too.
  const copied = trusted('<span class="copied" role="status" data-flash></span>');
  let label: SafeHtml = RECORD_LABEL;
  let sleeve = html`<div class="art"></div>`;
  if (recording.artworkUrl !== null) {
    const alt =
      recording.album === null
        ? texts.coverArtFor({ song: recording.title })
        : texts.coverOf({ album: recording.album });
    label = html`<img class="disc-label" src="${recording.artworkUrl}" alt="" referrerpolicy="no-referrer">`;
    sleeve = html`<div class="art"><img src="${recording.artworkUrl}" alt="${alt}" width="600" height="600" referrerpolicy="no-referrer" decoding="async"></div>`;
  }
  return html`<div class="cover" data-spin data-copy="${shortLink}" data-copy-failed="${texts.copyFailed}" data-copied="${texts.copied}" title="${texts.copyLink}" id="sleeve"><div class="disc" aria-hidden="true">${record(label)}</div>${sleeve}${copied}</div>`;
}

const CHEVRON = trusted(
  '<svg class="chev" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg>',
);
const MARKS_ON_MORE = 4;
// TIDAL's Design Guidelines forbid overlapping its diamond, so the next folded music app's mark takes its place.
const NEVER_STACKED: ReadonlySet<MusicAppId> = new Set(["tidal"]);

// A <details>, so it opens with the page's script blocked.
function moreMusicApps(
  links: readonly MusicAppLink[],
  button: (link: MusicAppLink) => SafeHtml,
  language: Language,
): SafeHtml | "" {
  if (links.length === 0) return "";
  const marks = links
    .filter((link) => !NEVER_STACKED.has(link.musicApp))
    .slice(0, MARKS_ON_MORE)
    .map((link) => html`<span class="music-app-${link.musicApp}">${musicAppIcon(link.musicApp)}</span>`);
  return html`<details class="more">
      <summary><span class="stack">${marks}</span>${TEXTS[language].moreMusicApps}<span class="count">${links.length}</span>${CHEVRON}</summary>
      <div class="fold">${links.map((link) => button(link))}</div>
    </details>`;
}

const COPY_ICON = trusted(
  `<svg viewBox="0 0 24 24" width="${MEASURES.roundButtonIcon}" height="${MEASURES.roundButtonIcon}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9"/></svg>`,
);
const SHARE_ICON = trusted(
  `<svg viewBox="0 0 24 24" width="${MEASURES.roundButtonIcon}" height="${MEASURES.roundButtonIcon}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3.5M8 7.5l4-4 4 4"/><path d="M7 11.5H6A1.5 1.5 0 0 0 4.5 13v6A1.5 1.5 0 0 0 6 20.5h12a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5h-1"/></svg>`,
);

// Both need the page's script, which unhides them. "Copied" goes in a status region beside Copy.
// Copy is filled for the Maker, who came to copy the link.
function passOn(shortLink: string, headline: string, maker: boolean, language: Language): SafeHtml {
  const texts = TEXTS[language];
  return html`<div class="pass-on" hidden>
      <span class="copy"><button class="round${maker ? " filled" : ""}" type="button" data-copy="${shortLink}" data-copy-failed="${texts.copyFailed}" data-copied="${texts.copied}" data-flash-in="copy-said" aria-label="${texts.copyLink}" title="${texts.copyLink}">${COPY_ICON}</button><span class="said" id="copy-said" role="status"></span></span>
      <button class="round" type="button" data-share="${shortLink}" data-title="${headline}" aria-label="${texts.share}" title="${texts.share}" hidden>${SHARE_ICON}</button>
    </div>`;
}

function cardInfo(bop: Bop, context: BopPageContext, shortLink: string, headline: string): SafeHtml {
  const { recording } = bop;
  const { savedMusicAppView, language } = context;
  const button = (link: MusicAppLink) => musicAppButton(link, savedMusicAppView.saveUrl(link.musicApp), language);
  const { shown, more } = inReaderOrder(bop.links, {
    country: context.country,
    savedMusicApp: savedMusicAppView.savedMusicApp,
  });
  return html`<div class="meta">
    <h1 class="title">${recording.title}</h1>
    ${recording.artist.length > 0 ? html`<p class="artist">${recording.artist}</p>` : ""}
    ${recording.album === null ? "" : html`<p class="album">${recording.album}</p>`}
    ${passOn(shortLink, headline, savedMusicAppView.maker !== null, language)}
  </div>
  <nav class="music-apps" aria-label="${TEXTS[language].listenOn}">
    ${shown.map((link) => button(link))}
    ${moreMusicApps(more, button, language)}
  </nav>`;
}

export interface BopPageContext {
  origin: string;
  language: Language;
  /** Null for no country, and for a Preview bot whatever its request says. */
  country: Country | null;
  savedMusicAppView: BopPageView;
  /** A look for the bop is running: the page listens for its real links. */
  looking: boolean;
}

// The page renders data-live only while a look for its bop runs; bopPageRules says how long it
// listens. iOS kills a background page's socket, and #63 saw that within 12 s, so a page coming back asks for the
// links found meanwhile and opens the socket again (../libs/bop/cases/live-links.json). #181 settled 2026-12-17
// by the owner, for boppin.de and the boppin apps. Without it those links show only on a reload, and a phone's
// browser is left in the background whenever its music app opens.
const SCRIPT = pageScript(`
${bopPageRulesScript("bopPageRules")}
${coverRulesScript("coverRules")}
${coverRetryScript("tryTheCoverAgain", "coverRules")}

function listen(livePath, linksPath, reader, openIn) {
  var listening = true, socket = null, doneAt = null;
  // A desktop's background tab keeps its socket: a link it sends meanwhile shows at once, and only its
  // Auto-open waits for the person to come back, even past the end of listening.
  var leftAt = document.visibilityState === "hidden" ? performance.now() : null, held = [];
  var timer = setTimeout(stop, Math.max(0, bopPageRules.stopsListeningAt(null) - performance.now()));

  function buttonOf(musicApp) {
    return document.querySelector('a.music-app[data-music-app="' + musicApp + '"]');
  }
  function shows(musicApp) {
    var button = buttonOf(musicApp);
    return !button ? "no button" : button.classList.contains("is-search") ? "search link" : "real link";
  }
  function turnReal(link, sentAt) {
    if (!bopPageRules.replaces(link, sentAt, doneAt, shows)) return;
    var button = buttonOf(link.musicApp);
    var name = button.querySelector(".name");
    button.href = link.url;
    name.replaceChildren(button.getAttribute("data-name"));
    if (openIn[0]) name.prepend(srOnly(openIn[0]));
    if (openIn[1]) name.append(srOnly(openIn[1]));
    button.classList.remove("is-search");
    var now = performance.now(), takenAt = bopPageRules.takesAt(now, leftAt, null);
    if (takenAt === null) held.push({ link: link, at: now });
    else autoOpen(link, takenAt);
  }
  function autoOpen(link, takenAt) {
    if (bopPageRules.autoOpens(reader, { musicApp: link.musicApp, real: true }, takenAt)) location.replace(link.url);
  }
  function srOnly(text) {
    var span = document.createElement("span");
    span.className = "sr-only";
    span.textContent = text;
    return span;
  }
  function apply(links, sentAt) {
    if (Array.isArray(links)) links.forEach(function (link) { turnReal(link, sentAt); });
  }
  function stop() {
    listening = false;
    clearTimeout(timer);
    disconnect();
  }
  function disconnect() {
    if (!socket) return;
    var open = socket;
    socket = null;
    open.onmessage = open.onclose = null;
    try { open.close(); } catch (error) {}
  }

  // A socket that can't open or drops changes nothing: the links are stored, and coming back or a reload shows them.
  function connect() {
    try {
      socket = new WebSocket(location.origin.replace(/^http/, "ws") + livePath);
      socket.onmessage = function (event) {
        var message;
        try { message = JSON.parse(event.data); } catch (error) { return; }
        if (!listening) return;
        var now = performance.now();
        if (message && message.type === "done") doneAt = now;
        apply(bopPageRules.linksIn(message), now);
        if (now >= bopPageRules.stopsListeningAt(doneAt)) stop();
      };
      socket.onclose = function () { socket = null; };
    } catch (error) {
      socket = null;
    }
  }
  connect();

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible") {
      leftAt = performance.now();
      return;
    }
    var askedAt = performance.now(), left = leftAt, waiting = held;
    leftAt = null;
    held = [];
    waiting.forEach(function (taken) { autoOpen(taken.link, bopPageRules.takesAt(taken.at, left, askedAt)); });
    if (!listening) return;
    // A timer held back in the background may not have fired yet.
    if (!bopPageRules.asksOnComingBack(askedAt, doneAt)) {
      stop();
      return;
    }
    // Also a socket that still says it is open: Safari says so of one it killed, until it tells its close.
    disconnect();
    connect();
    // The new socket's first message holds the same links, but Safari may never connect a socket opened after the
    // background (WebKit bug 308073, reported for addresses on a local network), where a fetch still works.
    fetch(linksPath, { headers: { Accept: "application/json" } })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (answer) { if (answer) apply(answer.links, performance.now()); })
      .catch(function () {});
  });
}

function tryTheCover(cover) {
  var address = cover.getAttribute("src"), label = document.querySelector("#sleeve img.disc-label");
  var tried = coverRules.start("sleeve", true);
  function draw() { cover.classList.toggle("not-there", tried.shows !== "the cover"); }
  function failed() {
    tried = coverRules.failed(tried, performance.now());
    draw();
    tryTheCoverAgain(tried, function (again) {
      tried = again;
      cover.src = address;
      if (label) label.src = address;
    });
  }
  cover.addEventListener("load", function () { tried = coverRules.loaded(tried); draw(); });
  cover.addEventListener("error", failed);
  if (!cover.complete) draw();
  else if (cover.naturalWidth > 0) cover.dispatchEvent(new Event("load"));
  else failed();
}
var sleeveCover = document.querySelector("#sleeve .art img");
if (sleeveCover) tryTheCover(sleeveCover);

var pair = document.querySelector(".pass-on");
if (pair) pair.hidden = false;
showShare();

var body = document.body;
// The Maker's arrival address says so only for this visit: a reload shows a Receiver's page, and the
// address bar holds the plain short link.
var address = body.getAttribute("data-address");
if (address) history.replaceState(history.state, "", address + location.hash);
var live = body.getAttribute("data-live");
if (live) listen(live, body.getAttribute("data-links"), { savedMusicApp: body.getAttribute("data-auto-open") || null, maker: body.hasAttribute("data-address") }, [body.getAttribute("data-open-in-before"), body.getAttribute("data-open-in-after")]);
// The page holds its question only where it may ask it: never while a music app is saved, or once asked.
var offer = document.querySelector(".save-offer");
if (!offer) return;
${saveOfferRulesScript("saveOfferRules")}
var offering = saveOfferRules.start(), asking = null;

document.addEventListener("click", function (event) {
  var musicApp = event.target.closest("a.music-app");
  if (musicApp) {
    var step = saveOfferRules.opened(offering, musicApp.getAttribute("data-music-app"));
    offering = step.offer;
    if (offering.offers === null) return;
    offer.querySelector("[data-save-offer-name]").textContent = musicApp.getAttribute("data-name");
    offer.querySelector("[data-save-offer-yes]").href = musicApp.getAttribute("data-save");
    offer.hidden = false;
    if (step.writesAsked) {
      asking = new AbortController();
      fetch(${JSON.stringify(ASKED_PATH)}, { keepalive: true, signal: asking.signal }).catch(function () {});
    }
    return;
  }
  // Yes writes the same cookie: an answer still on its way would put "asked" over the music app just saved.
  if (event.target.closest("[data-save-offer-yes]")) asking.abort();
  if (!event.target.closest("[data-save-offer-no]")) return;
  offering = saveOfferRules.notNow(offering);
  offer.hidden = true;
});`);

/** The song in one line (`@boppin/bop/cases/song-line.json`): the page's title and what Share passes on. */
export function songLine(title: string, artist: string): string {
  return artist.length > 0 ? `${title} – ${artist}` : title;
}

/** Pure, so warm-up can run it. */
export function bopPageOptions(bop: Bop, context: BopPageContext): PageOptions {
  const { recording } = bop;
  const { savedMusicAppView, language } = context;
  const texts = TEXTS[language];
  const shortLink = `${context.origin}${bopPagePath(recording.id)}`;
  const headline = songLine(recording.title, recording.artist);
  const [openInBefore, openInAfter] = aroundName(texts.openIn);
  const live: Record<string, string> = context.looking
    ? {
        live: liveEndpoint(recording.id),
        links: linksEndpoint(recording.id),
        "auto-open": savedMusicAppView.autoOpen ?? "",
        "open-in-before": openInBefore,
        "open-in-after": openInAfter,
      }
    : {};
  const [saveOfferBefore, saveOfferAfter] = aroundName(texts.saveOffer);

  return {
    language,
    title: `${headline} · ${SITE_NAME}`,
    // The same for every song: a chat app often reads the page before a look has found the real links.
    description: texts.bopPageDescription,
    markdownMeta: { title: `${headline} · ${SITE_NAME}`, description: TEXTS.en.bopPageDescription },
    bodyClass: "bop-page",
    noindex: true,
    og: {
      type: "music.song",
      title: headline,
      description: texts.bopPageDescription,
      image: recording.artworkUrl ?? `${context.origin}/og.png`,
      url: shortLink,
    },
    data: {
      "saved-music-app": savedMusicAppView.savedMusicApp ?? "",
      ...live,
      ...(savedMusicAppView.maker === null ? {} : { address: savedMusicAppView.maker.address }),
    },
    script: SCRIPT,
    // The Bop page's first frame waits for the sleeve, so a view transition finds the record and the sleeve in it.
    viewTransition: { script: BOP_PAGE_HEAD_SCRIPT, awaits: "sleeve" },
    markdown: () => bopPageMarkdown(bop, context),
    body: html`<main class="bop-page-wrap">
  ${artwork(bop, shortLink, language)}
  <div class="info">
    ${cardInfo(bop, context, shortLink, headline)}
    ${noticeText(savedMusicAppView.notice, language)}
  </div>
</main>
${
  savedMusicAppView.asks
    ? html`<div class="save-offer" role="region" aria-label="${texts.saveOfferLabel}" hidden>
  <p>${saveOfferBefore}<span data-save-offer-name></span>${saveOfferAfter}</p>
  <a class="btn yes" data-save-offer-yes href="/" rel="nofollow">${texts.saveOfferYes}</a>
  <button class="btn no" type="button" data-save-offer-no>${texts.saveOfferNo}</button>
</div>`
    : ""
}
<footer class="foot">
  ${wordmark(language)}
  <a href="/">${texts.shareBopLink}</a>
  ${savedMusicAppView.savedMusicApp === null || savedMusicAppView.stopUrl === null ? "" : html`<a href="${savedMusicAppView.stopUrl}" rel="nofollow">${texts.stopAutoOpen({ musicApp: musicAppName(savedMusicAppView.savedMusicApp) })}</a>`}
  ${privacyLink(language)}
</footer>`,
  };
}
