// PROTOTYPE for #482, not production: the Bop page's body (bop-page.ts) in Hono's JSX.
import { isRealMatch, type Bop, type MusicAppLink } from "@boppin/bop";
import { musicAppName, type MusicAppId } from "@boppin/catalog";
import { TEXTS, type Language } from "@boppin/texts/website";
import type { Child } from "hono/jsx";
import type { BopPageContext } from "../bop-page";
import { inReaderOrder } from "../music-app-order";
import type { BopPageView, Notice } from "../saved-music-app";
import {
  CHEVRON,
  COPY_ICON,
  END_MARKS,
  musicAppIcon,
  PrivacyLink,
  Record,
  RECORD_LABEL,
  SHARE_ICON,
  Wordmark,
} from "./parts";

const NUL = String.fromCodePoint(0);

/** In German the name sits mid-sentence ("In Spotify öffnen"), and no text holds the NUL that marks it. */
function aroundName(text: (values: { readonly musicApp: string }) => string): readonly [before: string, after: string] {
  const [before = "", after = ""] = text({ musicApp: NUL }).split(NUL);
  return [before, after];
}

function SrOnly({ text }: { readonly text: string }) {
  return text === "" ? null : <span class="sr-only">{text}</span>;
}

type ButtonProps = { readonly link: MusicAppLink; readonly view: BopPageView; readonly language: Language };

function MusicAppButton({ link, view, language }: ButtonProps) {
  const name = musicAppName(link.musicApp);
  const real = isRealMatch(link.match);
  const [before, after] = aroundName(real ? TEXTS[language].openIn : TEXTS[language].searchIn);
  return (
    <a
      class={`music-app music-app-${link.musicApp}${real ? "" : " is-search"}`}
      href={link.url}
      target="_blank"
      rel="noopener"
      data-music-app={link.musicApp}
      data-name={name}
      data-save={view.saveUrl(link.musicApp)}
    >
      {musicAppIcon(link.musicApp)}
      <span class="name">
        <SrOnly text={before} />
        {name}
        <SrOnly text={after} />
      </span>
      {END_MARKS}
    </a>
  );
}

type SongProps = { readonly bop: Bop; readonly shortLink: string; readonly language: Language };

function Artwork({ bop: { recording }, shortLink, language }: SongProps) {
  const texts = TEXTS[language];
  const cover = recording.artworkUrl;
  const alt =
    recording.album === null ? texts.coverArtFor({ song: recording.title }) : texts.coverOf({ album: recording.album });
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
        <Record>
          {cover === null ? RECORD_LABEL : <img class="disc-label" src={cover} alt="" referrerpolicy="no-referrer" />}
        </Record>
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

const MARKS_ON_MORE = 4;
// TIDAL's Design Guidelines forbid overlapping its diamond, so the next folded music app's mark takes its place.
const NEVER_STACKED: ReadonlySet<MusicAppId> = new Set(["tidal"]);

type MoreProps = { readonly links: readonly MusicAppLink[]; readonly view: BopPageView; readonly language: Language };

// A <details>, so it opens with the page's script blocked.
function MoreMusicApps({ links, view, language }: MoreProps) {
  if (links.length === 0) return null;
  const marks = links.filter((link) => !NEVER_STACKED.has(link.musicApp)).slice(0, MARKS_ON_MORE);
  return (
    <details class="more">
      <summary>
        <span class="stack">
          {marks.map(({ musicApp }) => (
            <span class={`music-app-${musicApp}`}>{musicAppIcon(musicApp)}</span>
          ))}
        </span>
        {TEXTS[language].moreMusicApps}
        <span class="count">{links.length}</span>
        {CHEVRON}
      </summary>
      <div class="fold">
        {links.map((link) => (
          <MusicAppButton link={link} view={view} language={language} />
        ))}
      </div>
    </details>
  );
}

type PassOnProps = {
  readonly shortLink: string;
  readonly headline: string;
  readonly maker: boolean;
  readonly language: Language;
};

// Hidden until the page's script runs, which both buttons need.
function PassOn({ shortLink, headline, maker, language }: PassOnProps) {
  const texts = TEXTS[language];
  return (
    <div class="pass-on" hidden>
      <span class="copy">
        <button
          class={maker ? "round filled" : "round"}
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
        data-title={headline}
        aria-label={texts.share}
        title={texts.share}
        hidden
      >
        {SHARE_ICON}
      </button>
    </div>
  );
}

function NoticeText({ notice, language }: { readonly notice: Notice | null; readonly language: Language }) {
  if (notice === null) return null;
  const texts = TEXTS[language];
  const values = { musicApp: musicAppName(notice.musicApp) };
  switch (notice.kind) {
    case "saved":
      return (
        <p class="notice" role="status">
          {texts.noticeSaved(values)}{" "}
          <a href={notice.undoUrl} rel="nofollow">
            {texts.undo}
          </a>
        </p>
      );
    case "opens-here":
      return (
        <p class="notice" role="status">
          {texts.noticeOpensHere(values)}
        </p>
      );
    case "stopped":
      return (
        <p class="notice" role="status">
          {texts.noticeStopped(values)}
        </p>
      );
    default:
      return notice satisfies never;
  }
}

function SaveOffer({ language }: { readonly language: Language }) {
  const texts = TEXTS[language];
  const [before, after] = aroundName(texts.saveOffer);
  return (
    <div class="save-offer" role="region" aria-label={texts.saveOfferLabel} hidden>
      <p>
        {before}
        <span data-save-offer-name=""></span>
        {after}
      </p>
      <a class="btn yes" data-save-offer-yes="" href="/" rel="nofollow">
        {texts.saveOfferYes}
      </a>
      <button class="btn no" type="button" data-save-offer-no="">
        {texts.saveOfferNo}
      </button>
    </div>
  );
}

function Foot({ view, language }: { readonly view: BopPageView; readonly language: Language }) {
  const texts = TEXTS[language];
  const { savedMusicApp, stopUrl } = view;
  return (
    <footer class="foot">
      <Wordmark language={language} />
      <a href="/">{texts.shareBopLink}</a>
      {savedMusicApp !== null && stopUrl !== null && (
        <a href={stopUrl} rel="nofollow">
          {texts.stopAutoOpen({ musicApp: musicAppName(savedMusicApp) })}
        </a>
      )}
      <PrivacyLink language={language} />
    </footer>
  );
}

export interface BopPageProps {
  readonly bop: Bop;
  readonly context: BopPageContext;
  readonly shortLink: string;
  readonly headline: string;
}

export const bopPage = (props: BopPageProps): Child => <BopPage {...props} />;

export function BopPage({ bop, context, shortLink, headline }: BopPageProps) {
  const { recording } = bop;
  const { savedMusicAppView: view, language } = context;
  const { shown, more } = inReaderOrder(bop.links, { country: context.country, savedMusicApp: view.savedMusicApp });
  return (
    <>
      <main class="bop-page-wrap">
        <Artwork bop={bop} shortLink={shortLink} language={language} />
        <div class="info">
          <div class="meta">
            <h1 class="title">{recording.title}</h1>
            {recording.artist.length > 0 && <p class="artist">{recording.artist}</p>}
            {recording.album !== null && <p class="album">{recording.album}</p>}
            <PassOn shortLink={shortLink} headline={headline} maker={view.maker !== null} language={language} />
          </div>
          <nav class="music-apps" aria-label={TEXTS[language].listenOn}>
            {shown.map((link) => (
              <MusicAppButton link={link} view={view} language={language} />
            ))}
            <MoreMusicApps links={more} view={view} language={language} />
          </nav>
          <NoticeText notice={view.notice} language={language} />
        </div>
      </main>
      {view.asks && <SaveOffer language={language} />}
      <Foot view={view} language={language} />
    </>
  );
}
