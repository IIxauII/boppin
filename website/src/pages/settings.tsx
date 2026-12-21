// Plain links and a <details>, so the page works without a script.

import { type MusicAppId, musicAppName } from "@boppin/catalog";
import { TEXTS, type Language } from "@boppin/texts/website";
import { type PageOptions, SITE_NAME } from "../components/layout";
import { mdLink, mdText } from "../components/markdown";
import { drawnOnce } from "../components/markup";
import { musicAppIcon } from "../components/music-app-icons";
import { SOURCE_CODE, STORE_LISTINGS, type StoreListing } from "../rules/contact";
import type { Reader } from "../rules/reader";
import { settingsDecision, type SettingsView } from "../rules/saved-music-app";

const icon = (path: string, className: string, size: number) =>
  drawnOnce(
    <svg
      class={className}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>,
  );
const BACK = icon("M15 5l-7 7 7 7", "chev-left", 22);
const FOLDS = icon("M5 9l7 7 7-7", "end folds", 18);
const GOES = icon("M9 5l7 7-7 7", "end", 18);
const LEAVES_PATH = "M7 17L17 7M8 7h9v9";
const LEAVES = icon(LEAVES_PATH, "end leaves", 18);
const TICK = icon("M5 12.5l4.5 4.5L19 7.5", "tick", 20);
const LEAVES_BUTTON = icon(LEAVES_PATH, "leaves", 18);

const shown = (listing: StoreListing) => listing.public || listing.test !== undefined;

function storesFor(phone: Reader["phone"], storeListings: readonly StoreListing[]): StoreListing[] {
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

type InLanguage = { readonly language: Language };

const choiceName = (musicApp: MusicAppId | null, language: Language) =>
  musicApp === null ? TEXTS[language].askEachTime : musicAppName(musicApp);

function Choice({ musicApp, url, saved, language }: SettingsView["choices"][number] & InLanguage) {
  return (
    <li>
      <a
        class={musicApp === null ? "row" : `row music-app-${musicApp}`}
        href={url}
        rel="nofollow"
        aria-current={saved ? "true" : undefined}
      >
        {musicApp !== null && musicAppIcon(musicApp)}
        <span class="name">{choiceName(musicApp, language)}</span>
        {saved && TICK}
      </a>
    </li>
  );
}

function OpenLinksIn({ view, language }: InLanguage & { readonly view: SettingsView }) {
  const texts = TEXTS[language];
  return (
    <details class="open-links">
      <summary class="row">
        <span class="name">{texts.changeMenuLabel}</span>
        <span class="value">{choiceName(view.savedMusicApp, language)}</span>
        {FOLDS}
      </summary>
      <ul aria-label={texts.changeMenuLabel}>
        {view.choices.map((choice) => (
          <Choice {...choice} language={language} />
        ))}
      </ul>
    </details>
  );
}

type PhoneStores = readonly [phone: StoreListing["phone"], listings: readonly StoreListing[]];

function byPhone(stores: readonly StoreListing[]): PhoneStores[] {
  return [...new Set(stores.map((listing) => listing.phone))].map((phone) => [
    phone,
    stores.filter((listing) => listing.phone === phone),
  ]);
}

function AppCards({ stores, language }: InLanguage & { readonly stores: readonly StoreListing[] }) {
  const texts = TEXTS[language];
  return byPhone(stores).map(([phone, listings]: PhoneStores) => (
    <section class="app-card">
      <img class="icon" src="/apple-touch-icon.png" alt="" width="56" height="56" />
      <h2>{texts.boppinFor({ phone })}</h2>
      <p>{texts.boppinAppLine}</p>
      <div class="stores">
        {listings
          .flatMap((listing) => entries(listing, language))
          .map(({ name, url }: StoreLink) => (
            <a class="btn primary" href={url}>
              {name}
              {LEAVES_BUTTON}
            </a>
          ))}
      </div>
    </section>
  ));
}

interface SettingsProps extends InLanguage {
  readonly view: SettingsView;
  readonly stores: readonly StoreListing[];
}

function Settings({ view, stores, language }: SettingsProps) {
  const texts = TEXTS[language];
  return (
    <main class="settings">
      <a class="back round" href="/" aria-label={texts.back} title={texts.back}>
        {BACK}
      </a>
      <h1 class="sr-only">{texts.settings}</h1>
      <div class="group">
        <OpenLinksIn view={view} language={language} />
      </div>
      <div class="group">
        <a class="row" href="/privacy">
          <span class="name">{texts.privacyLink}</span>
          {GOES}
        </a>
        <a class="row" href={SOURCE_CODE}>
          <span class="name">{texts.sourceCode}</span>
          {LEAVES}
        </a>
      </div>
      <AppCards stores={stores} language={language} />
    </main>
  );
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
export function settingsPage(reader: Reader, storeListings: readonly StoreListing[] = STORE_LISTINGS): PageOptions {
  const { language } = reader;
  const view = settingsDecision(reader);
  return {
    language,
    title: pageTitle(TEXTS[language]),
    description: TEXTS[language].sitePitch,
    bodyClass: "settings-page",
    noindex: true,
    body: <Settings view={view} stores={storesFor(reader.phone, storeListings)} language={language} />,
    variesOn: ["User-Agent"],
    markdownMeta: { title: pageTitle(TEXTS.en), description: TEXTS.en.sitePitch },
    markdown: (origin) =>
      [
        `# ${TEXTS.en.settings}`,
        `${mdText(TEXTS.en.changeMenuLabel)}: ${mdText(choiceName(view.savedMusicApp, "en"))}`,
        mdLink(TEXTS.en.privacyLink, `${origin}/privacy`),
        mdLink(TEXTS.en.sourceCode, SOURCE_CODE),
        ...storesMarkdown(storeListings),
      ].join("\n\n"),
  };
}
