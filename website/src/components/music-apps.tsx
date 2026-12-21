import { isRealMatch, type MusicAppLink } from "@boppin/bop";
import { type Country, inReaderOrder, musicAppName } from "@boppin/catalog";
import { TEXTS, type Language } from "@boppin/texts/website";
import type { Child } from "hono/jsx";
import { marksOnMoreApps } from "../rules/more-apps";
import type { BopPageView } from "../rules/saved-music-app";
import { drawnOnce } from "./markup";
import { musicAppIcon } from "./music-app-icons";

// Both marks are always there, so a found real link can cross-fade the magnifier into the arrow.
const END = drawnOnce(
  <span class="end" aria-hidden="true">
    <svg
      class="go"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M6 14 14 6M7 6h7v7" />
    </svg>
    <svg class="find" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <circle cx="8.5" cy="8.5" r="5" />
      <path d="m12.5 12.5 4 4" />
    </svg>
  </span>,
);

const CHEVRON = drawnOnce(
  <svg
    class="chev"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="m5 8 5 5 5-5" />
  </svg>,
);

/** In German the name sits mid-sentence ("In Spotify öffnen"), and no text holds the NUL that marks it. */
export function aroundName(
  text: (values: { readonly musicApp: string }) => string,
): readonly [before: string, after: string] {
  const [before = "", after = ""] = text({ musicApp: "\u0000" }).split("\u0000");
  return [before, after];
}

function SrOnly({ text }: { readonly text: string }) {
  return text === "" ? null : <span class="sr-only">{text}</span>;
}

interface MusicAppButtonProps {
  readonly link: MusicAppLink;
  readonly view: BopPageView;
  readonly language: Language;
}

function MusicAppButton({ link: { musicApp, url, match }, view, language }: MusicAppButtonProps) {
  const name = musicAppName(musicApp);
  const real = isRealMatch(match);
  const [before, after] = aroundName(real ? TEXTS[language].openIn : TEXTS[language].searchIn);
  return (
    <a
      class={`music-app music-app-${musicApp}${real ? "" : " is-search"}`}
      href={url}
      target="_blank"
      rel="noopener"
      data-music-app={musicApp}
      data-name={name}
      data-save={view.saveUrl(musicApp)}
    >
      {musicAppIcon(musicApp)}
      <span class="name">
        <SrOnly text={before} />
        {name}
        <SrOnly text={after} />
      </span>
      {END}
    </a>
  );
}

interface MoreMusicAppsProps {
  readonly links: readonly MusicAppLink[];
  readonly language: Language;
  readonly children: Child;
}

// A <details>, so it opens with the page's script blocked.
function MoreMusicApps({ links, language, children }: MoreMusicAppsProps) {
  return (
    <details class="more">
      <summary>
        <span class="stack">
          {marksOnMoreApps(links.map(({ musicApp }) => musicApp)).map((musicApp) => (
            <span class={`music-app-${musicApp}`}>{musicAppIcon(musicApp)}</span>
          ))}
        </span>
        {TEXTS[language].moreMusicApps}
        <span class="count">{links.length}</span>
        {CHEVRON}
      </summary>
      <div class="fold">{children}</div>
    </details>
  );
}

interface MusicAppsProps {
  readonly links: readonly MusicAppLink[];
  readonly view: BopPageView;
  readonly country: Country | null;
  readonly language: Language;
}

export function MusicApps({ links, view, country, language }: MusicAppsProps) {
  const { shown, more } = inReaderOrder(links, { country, savedMusicApp: view.savedMusicApp });
  const buttons = (some: readonly MusicAppLink[]) =>
    some.map((link) => <MusicAppButton link={link} view={view} language={language} />);
  return (
    <nav class="music-apps" aria-label={TEXTS[language].listenOn}>
      {buttons(shown)}
      {more.length > 0 && (
        <MoreMusicApps links={more} language={language}>
          {buttons(more)}
        </MoreMusicApps>
      )}
    </nav>
  );
}
