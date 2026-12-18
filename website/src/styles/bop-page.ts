import { type Mark, MARKS } from "@boppin/catalog";
import { CURVES, MEASURES as M, TIMES as T } from "../look";
import { pc, px, s } from "./css";
import { EMPTY_SLEEVE_DRAWING } from "./record";

const SHADES = Object.entries(MARKS)
  .flatMap(([musicApp, { shades }]: readonly [string, Mark]) =>
    shades === undefined
      ? []
      : [
          `.music-app-${musicApp} .ic{color:${shades.light}}`,
          `@media (prefers-color-scheme:dark){.music-app-${musicApp} .ic{color:${shades.dark}}}`,
        ],
  )
  .join("\n");

/** The Bop page: the sleeve, the song, its music apps and the save offer. */
export const BOP_PAGE_STYLES = `.bop-page-wrap{flex:1;width:100%;max-width:${px(M.bopPage)};margin:0 auto;padding:${px(M.bopPagePaddingTop)} ${px(M.bopPagePaddingHorizontal)} ${px(M.bopPagePaddingBottom)};
  display:flex;flex-direction:column;justify-content:center;gap:${px(M.bopPageGap)}}
.cover{position:relative;isolation:isolate;width:min(${pc(M.sleeveShare)},${px(M.sleeveMost)});margin:0 auto;cursor:pointer;-webkit-tap-highlight-color:transparent;
  transform:translateX(-${pc(M.sleeveLeftOfMiddle)}) perspective(1000px) rotateX(var(--lean-x,0deg)) rotateY(var(--lean-y,0deg))}
.cover .disc{position:absolute;z-index:-1;top:${pc(M.recordInSleeveInset)};left:${pc(M.recordInSleeveInset)};width:${pc(M.recordInSleeve)};transform:translateX(${pc(M.recordOut)});
  transition:transform ${s(T.tap)} ${CURVES.move};animation:slide ${s(T.slideOut)} ${s(T.slideOutDelay)} ${CURVES.move} backwards}
/* The landing (record-landing.ts): the landing page's waiting record and the Bop page's are one in the
   view transition, which moves it into its place half out of the sleeve. The sleeve is named too: a name
   only the new page has is painted on top, so the record ends behind it. Landed so, the record goes 6% of
   its width further in and back out as it settles, and no second one slides out. */
.landing.record-waits .deck .disc,.cover .disc{view-transition-name:record}
.cover .art{view-transition-name:sleeve}
::view-transition-group(record){animation-duration:${s(T.landing)};animation-timing-function:${CURVES.move}}
::view-transition-old(record),::view-transition-new(record){animation-duration:.3s}
.record-landed .cover .disc{animation:settle ${s(T.landingBounce)} ${s(T.landingBounceFrom)} ease-in-out}
@keyframes settle{50%{transform:translateX(${pc(M.recordOut - M.landingBounceDepth)})}}
.info{position:relative}
.cover.spinning .disc{transform:translateX(${pc(M.recordOutTapped)})}
@media (hover:hover){.cover:hover .disc{transform:translateX(${pc(M.recordOutTapped)})}}
@keyframes slide{from{transform:translateX(0)}}
.cover .copied{position:absolute;z-index:1;left:50%;bottom:${px(M.copiedAboveSleeve)};transform:translateX(-50%);padding:${px(M.copiedPaddingVertical)} ${px(M.copiedPaddingHorizontal)};border-radius:999px;
  background:var(--fg);color:var(--bg);font-size:${px(M.copiedText)};font-weight:600;white-space:nowrap;pointer-events:none;animation:rise ${s(T.copiedIn)} ease-out}
/* Hidden by opacity, not display, so screen readers keep the status region and read what lands in it. */
.cover .copied:empty{opacity:0}
/* The drawn record shows while the cover loads, and where it failed (not-there, set by the page's script). */
.art{position:relative;width:100%;aspect-ratio:1;border-radius:${px(M.sleeveRadius)};overflow:hidden;background:${EMPTY_SLEEVE_DRAWING}}
.art img{width:100%;height:100%;object-fit:cover}
.art img.not-there{visibility:hidden}
.title{font-size:${M.title};font-weight:700;line-height:${M.titleLineHeight};letter-spacing:${M.titleTracking}em;overflow-wrap:anywhere;text-wrap:balance}
.artist{margin-top:${px(M.artistGap)};font-size:${px(M.artist)};line-height:1.3}
.album{margin-top:${px(M.albumGap)};font-size:${px(M.album)};color:var(--muted)}
/* The title has the full width; Copy and Share sit beside the artist and the album, and are no taller
   than those two lines, so the music apps start where they would without them. The gap is the buttons'
   margin, not a column gap, so the lines keep the full width while the buttons are hidden. */
.meta{display:grid;grid-template-columns:minmax(0,1fr) auto;text-align:left;padding-bottom:${px(M.metaRulePadding)};border-bottom:${px(M.metaRule)} solid var(--meta-rule)}
.meta .title{grid-column:1/-1}
.meta .artist,.meta .album{grid-column:1;align-self:center;overflow-wrap:anywhere}
.pass-on{grid-column:2;grid-row:2/span 2;align-self:center;display:flex;gap:${px(M.roundButtonGap)};margin:8px 0 0 ${px(M.roundButtonsLeading)}}
.meta:not(:has(.artist)) .pass-on,.meta:not(:has(.album)) .pass-on{grid-row:2}
.round{display:inline-flex;align-items:center;justify-content:center;width:${px(M.roundButton)};height:${px(M.roundButton)};padding:0;border:${px(M.roundButtonEdge)} solid var(--round-button-edge);
  border-radius:50%;background:transparent;color:var(--fg);cursor:pointer;transition:background-color .15s ease,opacity .15s ease}
.round:hover{background:var(--fill-strong)}
.round.filled{background:var(--fg);border-color:var(--fg);color:var(--bg)}
.round.filled:hover{background:var(--fg);opacity:.85}
.round:focus-visible{border-radius:50%}
.settings-button.round,.back.round{width:${px(M.settingsButton)};height:${px(M.settingsButton)};background:var(--paper)}
.settings-button.round:hover,.back.round:hover{background:linear-gradient(var(--fill-strong),var(--fill-strong)),var(--paper)}
.pass-on .copy{position:relative;display:flex}
.pass-on .said{position:absolute;right:0;bottom:calc(100% + ${px(M.copiedAboveCopy)});padding:${px(M.copiedPaddingVertical)} ${px(M.copiedPaddingHorizontal)};border-radius:999px;background:var(--fg);color:var(--bg);
  font-size:${px(M.copiedText)};font-weight:600;line-height:1.2;white-space:nowrap;pointer-events:none;animation:pop ${s(T.copiedIn)} ease-out}
/* Hidden by opacity, not display, so screen readers keep the status region and read what lands in it. */
.pass-on .said:empty{opacity:0}
@keyframes pop{from{opacity:0;transform:translateY(${px(M.copiedRise)})}}
.notice{margin-top:16px;padding:10px 14px;border-radius:12px;background:var(--fill);font-size:14px;line-height:1.5;color:var(--muted)}
.notice a{color:var(--fg);font-weight:600;text-underline-offset:3px}
.music-apps{display:grid;gap:${px(M.musicAppsGap)};margin-top:${px(M.musicAppsTop)}}
.music-app{display:flex;align-items:center;gap:${px(M.musicAppGap)};min-height:${px(M.musicAppRow)};padding:0 ${px(M.musicAppPaddingTrailing)} 0 ${px(M.musicAppPaddingLeading)};border-radius:${px(M.musicAppRadius)};text-decoration:none;
  border:1px solid var(--music-app-edge);font-size:${px(M.musicAppText)};font-weight:600;transition:background-color .15s ease}
.music-app:hover{background:var(--highlighted-row)}
.music-app:active{background:var(--pressed-row)}
/* Marks that music-app-icons.ts fills with currentColor get their colour here. */
.music-app .ic{flex:none;color:var(--fg)}
${SHADES}
.music-app .name{min-width:0}
/* "More apps" is a row in the list, not a button of it: dashed, with the marks of what it holds. */
.more summary{display:flex;align-items:center;gap:${px(M.moreAppsGap)};min-height:${px(M.moreApps)};padding:0 ${px(M.musicAppPaddingTrailing)} 0 ${px(M.musicAppPaddingLeading)};border:1px dashed var(--music-app-edge);
  border-radius:${px(M.musicAppRadius)};font-size:${px(M.moreAppsText)};font-weight:500;cursor:pointer;list-style:none;transition:background-color .15s ease}
.more summary::-webkit-details-marker{display:none}
.more summary:hover{background:var(--highlighted-row)}
.more summary:active{background:var(--pressed-row)}
.more .stack{display:flex;flex:none;padding-left:${px(M.moreAppsStackInset + M.moreAppsMarkOverlap)}}
.more .stack .ic{display:block;width:${px(M.moreAppsMark)};height:${px(M.moreAppsMark)};margin-left:-${px(M.moreAppsMarkOverlap)};border-radius:50%;background:var(--bg);box-shadow:0 0 0 ${px(M.moreAppsMarkRing)} var(--bg)}
.more .count{margin-left:auto;font-size:${px(M.moreAppsCount)};color:var(--muted)}
.more .chev{flex:none;width:${px(M.moreAppsChevron)};height:${px(M.moreAppsChevron)};color:var(--muted);transition:transform ${s(T.moreAppsChevron)} ease}
.more[open] .chev{transform:rotate(180deg)}
.more .fold{display:grid;gap:${px(M.musicAppsGap)};margin-top:${px(M.musicAppsGap)}}
/* A search link differs from a real one only by its end mark: the magnifier where a real link has the
   arrow. Both sit in one box, so a real link found while the page is open swaps in without anything
   moving; reduced motion drops the fade with every other transition. */
.music-app .end{position:relative;flex:none;margin-left:auto;width:${px(M.endMark)};height:${px(M.endMark)};color:var(--muted)}
.music-app .end svg{position:absolute;inset:0;width:${px(M.endMark)};height:${px(M.endMark)};transition:opacity ${s(T.realLinkFade)} ease,transform ${s(T.realLinkFade)} ${CURVES.move}}
.music-app .find,.music-app.is-search .go{opacity:0;transform:scale(${M.endMarkFadeScale})}
.music-app.is-search .find{opacity:1;transform:none}
/* The one pane of glass, on purpose: it floats over the page, and it is small and only there when asked. */
.save-offer{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:5;width:min(440px,calc(100vw - 24px));
  display:flex;flex-wrap:wrap;align-items:center;gap:12px 10px;padding:16px;border-radius:16px;border:1px solid var(--line-strong);
  background:color-mix(in srgb,var(--bg) 82%,transparent);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);animation:rise .28s ${CURVES.move}}
.save-offer p{flex:1 1 100%;font-size:16px;line-height:1.4}
.save-offer .btn{flex:1;min-height:46px;padding:0 14px;font-size:14px}
.save-offer .yes{background:var(--fg);color:var(--bg);border-color:var(--fg)}
.save-offer .yes:hover{opacity:.85}
.save-offer .no{background:transparent}
@keyframes rise{from{opacity:0;transform:translate(-50%,14px)}}

@media (min-width:${px(M.twoColumnsFrom)}){
  .bop-page-wrap{max-width:${px(M.twoColumns)};display:grid;grid-template-columns:minmax(0,${px(M.twoColumnsColumn)}) minmax(0,${px(M.twoColumnsColumn)});justify-content:center;align-content:center;align-items:center;
    column-gap:${px(M.twoColumnsGap)};padding:${px(M.twoColumnsPaddingTop)} ${px(M.twoColumnsPaddingHorizontal)} ${px(M.twoColumnsPaddingBottom)}}
  .bop-page-wrap .cover{width:100%;max-width:${px(M.twoColumnsColumn)};transform:perspective(1000px) rotateX(var(--lean-x,0deg)) rotateY(var(--lean-y,0deg))}
  .bop-page-wrap .title{font-size:${px(M.titleWide)}}
}`;
