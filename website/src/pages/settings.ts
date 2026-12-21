// Plain links and a <details>, so the page works without a script.

import { musicAppName } from "@boppin/catalog";
import { TEXTS, type Language } from "@boppin/texts/website";
import { readerLanguage } from "../rules/accept";
import { SOURCE_CODE, STORE_LISTINGS, type StoreListing } from "../rules/contact";
import { html, trusted, type SafeHtml } from "../components/html";
import { pageResponse, SITE_NAME } from "../components/layout";
import { mdLink, mdText } from "../components/markdown";
import { musicAppIcon } from "../components/music-app-icons";
import { readerCountry } from "../rules/reader-country";
import { settingsDecision, type SettingsView } from "../rules/saved-music-app";

const icon = (path: string, className: string, size: number) =>
  trusted(
    `<svg class="${className}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${path}</svg>`,
  );
const BACK = icon('<path d="M15 5l-7 7 7 7"/>', "chev-left", 22);
const FOLDS = icon('<path d="M5 9l7 7 7-7"/>', "end folds", 18);
const GOES = icon('<path d="M9 5l7 7-7 7"/>', "end", 18);
const LEAVES_PATH = '<path d="M7 17L17 7M8 7h9v9"/>';
const LEAVES = icon(LEAVES_PATH, "end leaves", 18);
const TICK = icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>', "tick", 20);
const LEAVES_BUTTON = icon(LEAVES_PATH, "leaves", 18);

/** An iPad whose Safari calls itself a Mac can't be told from a computer, so it sees every store. */
function readerPhone(userAgent: string | null): StoreListing["phone"] | null {
  if (userAgent === null) return null;
  if (/iPhone|iPod|iPad/u.test(userAgent)) return "iPhone";
  if (userAgent.includes("Android")) return "Android";
  return null;
}

const shown = (listing: StoreListing) => listing.public || listing.test !== undefined;

function storesFor(request: Request, storeListings: readonly StoreListing[]): StoreListing[] {
  const phone = readerPhone(request.headers.get("User-Agent"));
  return storeListings.filter((listing) => shown(listing) && (phone === null || listing.phone === phone));
}

interface StoreLink {
  readonly name: string;
  readonly url: string;
}

function entries(listing: StoreListing, language: Language): StoreLink[] {
  if (listing.public || listing.test === undefined) return [{ name: listing.name, url: listing.url[language] }];
  const texts = TEXTS[language];
  return [
    { name: texts.testGroup, url: listing.test.group },
    { name: texts.storeTest({ store: listing.name }), url: listing.test.optIn },
  ];
}

function openLinksIn(view: SettingsView, language: Language): SafeHtml {
  const texts = TEXTS[language];
  const named = view.savedMusicApp === null ? texts.askEachTime : musicAppName(view.savedMusicApp);
  const choices = view.choices.map(({ musicApp, url, saved }) => {
    const current = saved ? trusted(' aria-current="true"') : "";
    const name = musicApp === null ? texts.askEachTime : musicAppName(musicApp);
    const mark = musicApp === null ? "" : musicAppIcon(musicApp);
    return html`<li><a class="row${musicApp === null ? "" : ` music-app-${musicApp}`}" href="${url}" rel="nofollow"${current}>${mark}<span class="name">${name}</span>${saved ? TICK : ""}</a></li>`;
  });
  return html`<details class="open-links"><summary class="row"><span class="name">${texts.changeMenuLabel}</span><span class="value">${named}</span>${FOLDS}</summary><ul aria-label="${texts.changeMenuLabel}">${choices}</ul></details>`;
}

type PhoneStores = readonly [phone: StoreListing["phone"], listings: readonly StoreListing[]];

function byPhone(stores: readonly StoreListing[]): PhoneStores[] {
  return [...new Set(stores.map((listing) => listing.phone))].map((phone) => [
    phone,
    stores.filter((listing) => listing.phone === phone),
  ]);
}

function appCards(stores: readonly StoreListing[], language: Language): SafeHtml[] {
  const texts = TEXTS[language];
  return byPhone(stores).map(([phone, listings]: PhoneStores) => {
    const buttons = listings
      .flatMap((listing) => entries(listing, language))
      .map(({ name, url }: StoreLink) => html`<a class="btn primary" href="${url}">${name}${LEAVES_BUTTON}</a>`);
    return html`<section class="app-card"><img class="icon" src="/apple-touch-icon.png" alt="" width="56" height="56"><h2>${texts.boppinFor({ phone })}</h2><p>${texts.boppinAppLine}</p><div class="stores">${buttons}</div></section>`;
  });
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
  ${appCards(stores, language)}
</main>`;
}

/** Not filtered by phone: an agent reading the markdown poses as none. */
function storesMarkdown(storeListings: readonly StoreListing[]): string[] {
  return byPhone(storeListings.filter((listing) => shown(listing))).flatMap(([phone, listings]: PhoneStores) => [
    `## ${mdText(TEXTS.en.boppinFor({ phone }))}`,
    listings
      .flatMap((listing) => entries(listing, "en"))
      .map(({ name, url }: StoreLink) => `- ${mdLink(name, url)}`)
      .join("\n"),
  ]);
}

const pageTitle = (texts: (typeof TEXTS)[Language]) => `${texts.settings} · ${SITE_NAME}`;

/** The markdown leaves the picks out, as they only set a browser's cookie. */
export function settingsPage(request: Request, storeListings: readonly StoreListing[] = STORE_LISTINGS): Response {
  const language = readerLanguage(request.headers.get("Accept-Language"));
  const view = settingsDecision(request, readerCountry(request));
  return pageResponse({
    language,
    title: pageTitle(TEXTS[language]),
    description: TEXTS[language].sitePitch,
    bodyClass: "settings-page",
    noindex: true,
    body: body(view, storesFor(request, storeListings), language),
    variesOn: ["User-Agent"],
    markdownMeta: { title: pageTitle(TEXTS.en), description: TEXTS.en.sitePitch },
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
