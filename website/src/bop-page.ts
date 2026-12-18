import { type Country, musicAppName, type MusicAppId } from "@boppin/catalog";
import { inReaderOrder } from "./music-app-order";
import type { BopPageView } from "./saved-music-app";
import { MEASURES } from "./look";
import { bopPagePath, isRealMatch, type MusicAppLink, type Bop } from "@boppin/bop";
import { BOP_PAGE_SCRIPT } from "./bop-page-script";
import { TEXTS, type Language } from "@boppin/texts/website";
import { musicAppIcon } from "./music-app-icons";
import { html, trusted, type SafeHtml } from "./html";
import { privacyLink, RECORD_LABEL, record, SITE_NAME, wordmark, type PageOptions } from "./layout";
import { bopPageMarkdown } from "./markdown-pages";
import { noticeText } from "./notice";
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
function aroundName(text: (values: { readonly musicApp: string }) => string): readonly [before: string, after: string] {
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
  readonly origin: string;
  readonly language: Language;
  /** Null for no country, and for a Preview bot whatever its request says. */
  readonly country: Country | null;
  readonly savedMusicAppView: BopPageView;
  /** A look for the bop is running: the page listens for its real links. */
  readonly looking: boolean;
}

/** The song in one line (`@boppin/bop/cases/song-line.json`): the page's title and what Share passes on. */
export function songLine(title: string, artist: string): string {
  return artist.length > 0 ? `${title} – ${artist}` : title;
}

/** For the `<body>`'s data attributes: where the page's script listens for real links, and what it needs to show and open one. */
function liveData(id: string, { savedMusicAppView, language }: BopPageContext): Record<string, string> {
  const [openInBefore, openInAfter] = aroundName(TEXTS[language].openIn);
  return {
    live: liveEndpoint(id),
    links: linksEndpoint(id),
    "auto-open": savedMusicAppView.autoOpen ?? "",
    "open-in-before": openInBefore,
    "open-in-after": openInAfter,
  };
}

/** The question whether to save the music app just opened. The page's script names the music app and shows it. */
function saveOffer(language: Language): SafeHtml {
  const texts = TEXTS[language];
  const [before, after] = aroundName(texts.saveOffer);
  return html`<div class="save-offer" role="region" aria-label="${texts.saveOfferLabel}" hidden>
  <p>${before}<span data-save-offer-name></span>${after}</p>
  <a class="btn yes" data-save-offer-yes href="/" rel="nofollow">${texts.saveOfferYes}</a>
  <button class="btn no" type="button" data-save-offer-no>${texts.saveOfferNo}</button>
</div>`;
}

function foot({ savedMusicApp, stopUrl }: BopPageView, language: Language): SafeHtml {
  const texts = TEXTS[language];
  return html`<footer class="foot">
  ${wordmark(language)}
  <a href="/">${texts.shareBopLink}</a>
  ${savedMusicApp === null || stopUrl === null ? "" : html`<a href="${stopUrl}" rel="nofollow">${texts.stopAutoOpen({ musicApp: musicAppName(savedMusicApp) })}</a>`}
  ${privacyLink(language)}
</footer>`;
}

/** Pure, so warm-up can run it. */
export function bopPageOptions(bop: Bop, context: BopPageContext): PageOptions {
  const { recording } = bop;
  const { savedMusicAppView, language } = context;
  const texts = TEXTS[language];
  const shortLink = `${context.origin}${bopPagePath(recording.id)}`;
  const headline = songLine(recording.title, recording.artist);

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
      ...(context.looking ? liveData(recording.id, context) : {}),
      ...(savedMusicAppView.maker === null ? {} : { address: savedMusicAppView.maker.address }),
    },
    script: BOP_PAGE_SCRIPT,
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
${savedMusicAppView.asks ? saveOffer(language) : ""}
${foot(savedMusicAppView, language)}`,
  };
}
