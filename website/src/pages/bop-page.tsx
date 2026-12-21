import { type Country, musicAppName } from "@boppin/catalog";
import type { BopPageView } from "../rules/saved-music-app";
import { MEASURES } from "../rules/look";
import { bopPagePath, type Bop } from "@boppin/bop";
import { SCRIPTS } from "../built-scripts";
import { TEXTS, type Language } from "@boppin/texts/website";
import type { Child } from "hono/jsx";
import { aroundName, MusicApps } from "../components/music-apps";
import { SITE_NAME, type PageOptions } from "../components/layout";
import { drawnOnce } from "../components/markup";
import { Foot, Record as TurningRecord, RECORD_LABEL } from "../components/page-parts";
import { withElements } from "../components/with-elements";
import { bopPageMarkdown } from "./markdown-pages";
import { NoticeLine } from "../components/notice";
import { bopEndpoint, liveEndpoint } from "../rules/endpoints";

const buttonIcon = (shapes: Child) =>
  drawnOnce(
    <svg
      viewBox="0 0 24 24"
      width={MEASURES.roundButtonIcon}
      height={MEASURES.roundButtonIcon}
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {shapes}
    </svg>,
  );
const COPY_ICON = buttonIcon(
  <>
    <rect x="9" y="9" width="11" height="11" rx="2.5" />
    <path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9" />
  </>,
);
const SHARE_ICON = buttonIcon(
  <>
    <path d="M12 15V3.5M8 7.5l4-4 4 4" />
    <path d="M7 11.5H6A1.5 1.5 0 0 0 4.5 13v6A1.5 1.5 0 0 0 6 20.5h12a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5h-1" />
  </>,
);

interface SongProps {
  readonly bop: Bop;
  readonly context: BopPageContext;
  readonly shortLink: string;
}

function Artwork({ bop: { recording }, context: { language }, shortLink }: SongProps) {
  const texts = TEXTS[language];
  const cover = recording.artworkUrl;
  const alt =
    recording.album === null ? texts.coverArtFor({ song: recording.title }) : texts.coverOf({ album: recording.album });
  const label =
    cover === null ? RECORD_LABEL : <img class="disc-label" src={cover} alt="" referrerpolicy="no-referrer" />;
  return (
    <div
      class="cover"
      data-spin=""
      data-copy={shortLink}
      data-copy-failed={texts.copyFailed}
      data-copied={texts.copied}
      title={texts.copyLink}
      id="sleeve"
    >
      <div class="disc" aria-hidden="true">
        <TurningRecord label={label} />
      </div>
      <div class="art">
        {cover !== null && (
          <img src={cover} alt={alt} width="600" height="600" referrerpolicy="no-referrer" decoding="async" />
        )}
      </div>
      <span class="copied" role="status" data-flash=""></span>
    </div>
  );
}

// Hidden until the page's script runs, which both buttons need.
function PassOn({ bop: { recording }, context: { language, savedMusicAppView }, shortLink }: SongProps) {
  const texts = TEXTS[language];
  return (
    <div class="pass-on" hidden>
      <span class="copy">
        <button
          class={savedMusicAppView.maker === null ? "round" : "round filled"}
          type="button"
          data-copy={shortLink}
          data-copy-failed={texts.copyFailed}
          data-copied={texts.copied}
          data-flash-in="copy-said"
          aria-label={texts.copyLink}
          title={texts.copyLink}
        >
          {COPY_ICON}
        </button>
        <span class="said" id="copy-said" role="status"></span>
      </span>
      <button
        class="round"
        type="button"
        data-share={shortLink}
        data-title={songLine(recording.title, recording.artist)}
        aria-label={texts.share}
        title={texts.share}
        hidden
      >
        {SHARE_ICON}
      </button>
    </div>
  );
}

function Song(props: SongProps) {
  const { recording } = props.bop;
  return (
    <div class="meta">
      <h1 class="title">{recording.title}</h1>
      {recording.artist.length > 0 && <p class="artist">{recording.artist}</p>}
      {recording.album !== null && <p class="album">{recording.album}</p>}
      <PassOn {...props} />
    </div>
  );
}

export interface BopPageContext {
  readonly origin: string;
  readonly language: Language;
  readonly country: Country | null;
  readonly savedMusicAppView: BopPageView;
  readonly looking: boolean;
}

export function songLine(title: string, artist: string): string {
  return artist.length > 0 ? `${title} – ${artist}` : title;
}

function liveData(id: string, { savedMusicAppView, language }: BopPageContext): Record<string, string> {
  const [openInBefore, openInAfter] = aroundName(TEXTS[language].openIn);
  return {
    live: liveEndpoint(id),
    bop: bopEndpoint(id),
    "auto-open": savedMusicAppView.autoOpen ?? "",
    "open-in-before": openInBefore,
    "open-in-after": openInAfter,
  };
}

function SaveOffer({ language }: { readonly language: Language }) {
  const texts = TEXTS[language];
  return (
    <div class="save-offer" role="region" aria-label={texts.saveOfferLabel} hidden>
      <p>{withElements(texts.saveOffer, { musicApp: <span data-save-offer-name=""></span> })}</p>
      <a class="btn yes" data-save-offer-yes="" href="/" rel="nofollow">
        {texts.saveOfferYes}
      </a>
      <button class="btn no" type="button" data-save-offer-no="">
        {texts.saveOfferNo}
      </button>
    </div>
  );
}

function BopPageFoot({ view, language }: { readonly view: BopPageView; readonly language: Language }) {
  return (
    <Foot language={language}>
      {view.savedMusicApp !== null && view.stopUrl !== null && (
        <a href={view.stopUrl} rel="nofollow">
          {TEXTS[language].stopAutoOpen({ musicApp: musicAppName(view.savedMusicApp) })}
        </a>
      )}
    </Foot>
  );
}

function Body(props: SongProps) {
  const { savedMusicAppView: view, country, language } = props.context;
  return (
    <>
      <main class="bop-page-wrap">
        <Artwork {...props} />
        <div class="info">
          <Song {...props} />
          <MusicApps links={props.bop.links} view={view} country={country} language={language} />
          {view.notice !== null && <NoticeLine notice={view.notice} language={language} />}
        </div>
      </main>
      {view.asks && <SaveOffer language={language} />}
      <BopPageFoot view={view} language={language} />
    </>
  );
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
    script: SCRIPTS.bopPage,
    // A view transition has to find the record and the sleeve in the Bop page's first frame.
    viewTransition: { script: SCRIPTS.bopPageHead, awaits: "sleeve" },
    markdown: () => bopPageMarkdown(bop, context),
    body: <Body bop={bop} context={context} shortLink={shortLink} />,
  };
}
