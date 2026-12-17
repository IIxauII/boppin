// boppin.de's Settings page, the boppin apps' Settings without "How to share" and "Version". Plain links and a
// <details>, so it works without a script: a pick is a page load that ends back here with the list folded, and the
// first row naming the pick is all that confirms it.

import { musicAppName } from "@boppin/catalog";
import { TEXTS, type Language } from "@boppin/texts/website";
import { readerLanguage } from "./accept";
import { SOURCE_CODE, STORE_LISTINGS, type StoreListing } from "./contact";
import { html, trusted, type SafeHtml } from "./html";
import { pageResponse, SITE_NAME } from "./layout";
import { mdLink, mdText } from "./markdown";
import { musicAppIcon } from "./music-app-icons";
import { readerCountry } from "./reader-country";
import { settingsDecision, type SettingsView } from "./saved-music-app";

const icon = (path: string, className: string, size: number) =>
  trusted(`<svg class="${className}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${path}</svg>`);
const BACK = icon('<path d="M15 5l-7 7 7 7"/>', "chev-left", 22);
const FOLDS = icon('<path d="M5 9l7 7 7-7"/>', "end folds", 18);
const GOES = icon('<path d="M9 5l7 7-7 7"/>', "end", 18);
const LEAVES_PATH = '<path d="M7 17L17 7M8 7h9v9"/>';
const LEAVES = icon(LEAVES_PATH, "end leaves", 18);
const TICK = icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>', "tick", 20);
const LEAVES_BUTTON = icon(LEAVES_PATH, "leaves", 18);

/**
 * The phone a reader's browser names, read from its user agent so the card needs no script. An iPad counts as an
 * iPhone, since the iPhone app runs there. An iPad's Safari that calls itself a Mac reads as a computer, and a
 * computer sees every store.
 */
function readerPhone(userAgent: string | null): StoreListing["phone"] | null {
  if (userAgent === null) return null;
  if (/iPhone|iPod|iPad/.test(userAgent)) return "iPhone";
  if (/Android/.test(userAgent)) return "Android";
  return null;
}

const shown = (listing: StoreListing) => listing.public || listing.test !== undefined;

/** The shown listings a reader's phone can use, every shown one on a computer, in the listings' own order. */
function storesFor(request: Request, storeListings: readonly StoreListing[]): StoreListing[] {
  const phone = readerPhone(request.headers.get("User-Agent"));
  return storeListings.filter((listing) => shown(listing) && (phone === null || listing.phone === phone));
}

/** A public listing's button leads to the store; a test's leads to its group, the first of its two steps. */
function entry(listing: StoreListing, language: Language): { name: string; url: string } {
  if (listing.public || listing.test === undefined) return { name: listing.name, url: listing.url[language] };
  return { name: TEXTS[language].storeTest({ store: listing.name }), url: listing.test.group };
}

/** A test's second step, Play's opt-in page, as words before a link and the link's own words. */
function testSteps(listing: StoreListing, language: Language): { first: string; then: string; optIn: string } | null {
  if (listing.public || listing.test === undefined) return null;
  const texts = TEXTS[language];
  return { first: texts.storeTestFirst({ phone: listing.phone }), then: texts.storeTestThen({ store: listing.name }), optIn: listing.test.optIn };
}

function openLinksIn(view: SettingsView, language: Language): SafeHtml {
  const texts = TEXTS[language];
  const named = view.savedMusicApp === null ? texts.askEachTime : musicAppName(view.savedMusicApp);
  const choices = view.choices.map(({ musicApp, url, saved }) => {
    const current = saved ? trusted(' aria-current="true"') : "";
    const name = musicApp === null ? texts.askEachTime : musicAppName(musicApp);
    // The class names the music app, as on a bop page, so its mark gets the colour styles.ts gives it.
    const mark = musicApp === null ? "" : musicAppIcon(musicApp);
    return html`<li><a class="row${musicApp === null ? "" : ` music-app-${musicApp}`}" href="${url}" rel="nofollow"${current}>${mark}<span class="name">${name}</span>${saved ? TICK : ""}</a></li>`;
  });
  return html`<details class="open-links"><summary class="row"><span class="name">${texts.changeMenuLabel}</span><span class="value">${named}</span>${FOLDS}</summary><ul aria-label="${texts.changeMenuLabel}">${choices}</ul></details>`;
}

/** No card where no store serves the reader's phone, and nothing in its place. */
function appCard(stores: readonly StoreListing[], language: Language): SafeHtml | "" {
  if (stores.length === 0) return "";
  const buttons = stores.map((listing) => entry(listing, language)).map(({ name, url }) => html`<a class="btn primary" href="${url}">${name}${LEAVES_BUTTON}</a>`);
  const tests = stores.flatMap((listing) => testSteps(listing, language) ?? []).map(({ first, then, optIn }) => html`<p class="test-steps">${first} <a href="${optIn}">${then}</a>.</p>`);
  return html`<section class="app-card"><img class="icon" src="/apple-touch-icon.png" alt="" width="56" height="56"><h2>${boppinFor(stores, language)}</h2><p>${TEXTS[language].boppinAppLine}</p><div class="stores">${buttons}</div>${tests}</section>`;
}

function body(view: SettingsView, stores: readonly StoreListing[], language: Language): SafeHtml {
  const texts = TEXTS[language];
  return html`<main class="settings">
  <a class="back round" href="/" aria-label="${texts.back}" title="${texts.back}">${BACK}</a>
  <h1 class="sr-only">${texts.settings}</h1>
  <div class="group">${openLinksIn(view, language)}</div>
  <div class="group">
    <a class="row" href="/privacy"><span class="name">${texts.privacyLink}</span>${GOES}</a>
    <a class="row" href="${SOURCE_CODE}"><span class="name">${texts.sourceCode}</span>${LEAVES}</a>
  </div>
  ${appCard(stores, language)}
</main>`;
}

function boppinFor(storeListings: readonly StoreListing[], language: Language): string {
  const texts = TEXTS[language];
  const phones = storeListings.map((listing) => listing.phone);
  const last = phones.pop() ?? "";
  return texts.boppinFor({ phones: phones.length === 0 ? last : texts.andList({ list: phones.join(", "), last }) });
}

/** Every shown store listing, for every reader: an agent reading the markdown poses as no phone. */
function storesMarkdown(storeListings: readonly StoreListing[]): string[] {
  const stores = storeListings.filter(shown);
  if (stores.length === 0) return [];
  const line = (listing: StoreListing) => {
    const { name, url } = entry(listing, "en");
    const steps = testSteps(listing, "en");
    return `- ${mdLink(name, url)}${steps === null ? "" : `: ${mdText(steps.first)} ${mdLink(steps.then, steps.optIn)}.`}`;
  };
  return [`## ${mdText(boppinFor(stores, "en"))}`, stores.map(line).join("\n")];
}

/**
 * The markdown stays English, as every page's does, and leaves the picks out: they only set a browser's cookie.
 * `storeListings` is an input, as the landing page's source music apps are, so a test can make one public. The card
 * at the page's end shows only the stores the reader's phone can use, so the HTML varies on the user agent.
 */
export function settingsPage(request: Request, storeListings: readonly StoreListing[] = STORE_LISTINGS): Response {
  const language = readerLanguage(request.headers.get("Accept-Language"));
  const view = settingsDecision(request, readerCountry(request));
  const title = (texts: (typeof TEXTS)[Language]) => `${texts.settings} · ${SITE_NAME}`;
  return pageResponse({
    language,
    title: title(TEXTS[language]),
    description: TEXTS[language].sitePitch,
    bodyClass: "settings-page",
    noindex: true,
    body: body(view, storesFor(request, storeListings), language),
    variesOn: ["User-Agent"],
    markdownMeta: { title: title(TEXTS.en), description: TEXTS.en.sitePitch },
    markdown: (origin) =>
      [
        `# ${TEXTS.en.settings}`,
        `${mdText(TEXTS.en.changeMenuLabel)}: ${mdText(view.savedMusicApp === null ? TEXTS.en.askEachTime : musicAppName(view.savedMusicApp))}`,
        mdLink(TEXTS.en.privacyLink, `${origin}/privacy`),
        mdLink(TEXTS.en.sourceCode, SOURCE_CODE),
        ...storesMarkdown(storeListings),
      ].join("\n\n"),
  });
}
