import { MARKS } from "@boppin/catalog";
import { PHONES_PICK, WIDE_PAGE } from "./first-screen";
import { COLOUR_PROPERTIES, CURVES, EMPTY_SLEEVE, GRAIN, MEASURES as M, RECORD, RULES, TIMES as T } from "./look";

// The look is flat black and white (the system setting picks which way round), hairline borders, no
// shadows and the device's own font; the only colour is album covers and the music apps' own marks.
// A page is one request and loads no font.

// Every colour, measure, time and curve the look file holds comes from look.ts, which libs/look writes.
const px = (value: number | string): string => (typeof value === "number" ? `${value}px` : value);
const s = (ms: number): string => `${ms / 1000}s`;
const pc = (share: number): string => `${Math.round(share * 10000) / 100}%`;

/** The paper grain's tile, in the ink of one scheme: black or white, as the look file names it. */
function grain(ink: string, strength: number): string {
  const channel = parseInt(ink.slice(1, 3), 16) / 255;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${GRAIN.tile}' height='${GRAIN.tile}'><filter id='n'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='${GRAIN.baseFrequency}' numOctaves='${GRAIN.octaves}' stitchTiles='stitch'/>` +
    `<feColorMatrix values='0 0 0 0 ${channel} 0 0 0 0 ${channel} 0 0 0 0 ${channel} ${strength} 0 0 0 -${(strength / GRAIN.offsetDivisor).toFixed(3)}'/></filter>` +
    `<rect width='${GRAIN.tile}' height='${GRAIN.tile}' filter='url(#n)'/></svg>`;
  return `url("data:image/svg+xml,${svg.replace(/</g, "%3C").replace(/>/g, "%3E").replace(/#/g, "%23")}")`;
}

/** The record's vinyl: plain inside each band's fade in, grooves from its from to its to, plain again after its fade out. */
const VINYL_BANDS = [
  `var(--vinyl) ${pc(RECORD.grooveBands[0].fadeIn)}`,
  ...RECORD.grooveBands.map(({ from, to, fadeOut }, index) => {
    const next = RECORD.grooveBands[index + 1];
    return `transparent ${pc(from)} ${pc(to)},var(--vinyl) ${pc(fadeOut)}${next === undefined ? "" : ` ${pc(next.fadeIn)}`}`;
  }),
].join(",");

const SHEEN_STOPS = RECORD.sheenStops.map(({ at, colour }, index) => {
  if (index === 0) return `${colour} 0 ${pc(at)}`;
  return index === RECORD.sheenStops.length - 1 ? `${colour} ${pc(at)} 100%` : `${colour} ${pc(at)}`;
}).join(",");
const SHEEN_RING = `radial-gradient(closest-side,transparent ${pc(RECORD.sheenRing.fadeIn)},#000 ${pc(RECORD.sheenRing.from)} ${pc(RECORD.sheenRing.to)},transparent ${pc(RECORD.sheenRing.fadeOut)})`;

/** The record drawn where a sleeve has no cover: a radial gradient at closest-side reads its diameters' shares as its stops. */
const SOFT = 0.005;
const EMPTY_SLEEVE_DRAWING =
  `radial-gradient(circle closest-side,var(--empty-sleeve-record) 0 ${pc(EMPTY_SLEEVE.spindle)},var(--empty-sleeve-label) ${pc(EMPTY_SLEEVE.spindle + SOFT)} ${pc(EMPTY_SLEEVE.label)},` +
  `var(--empty-sleeve-record) ${pc(EMPTY_SLEEVE.label + SOFT)} ${pc(EMPTY_SLEEVE.record)},transparent ${pc(EMPTY_SLEEVE.record + SOFT)}),var(--empty-sleeve-ground)`;

const SHADES = Object.entries(MARKS)
  .flatMap(([musicApp, { shades }]) =>
    shades === undefined
      ? []
      : [`.music-app-${musicApp} .ic{color:${shades.light}}`, `@media (prefers-color-scheme:dark){.music-app-${musicApp} .ic{color:${shades.dark}}}`],
  )
  .join("\n");

export const STYLES = `
:root{
  color-scheme:light dark;
  ${COLOUR_PROPERTIES.light};
  --grain:${grain(GRAIN.ink.light, GRAIN.lightStrength)};
  --font:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;
  /* The page, opaque, for whatever the record can pass under. */
  --paper:var(--grain) var(--bg);
}
@media (prefers-color-scheme:dark){:root{
  ${COLOUR_PROPERTIES.dark};
  --grain:${grain(GRAIN.ink.dark, GRAIN.darkStrength)};
}}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%;overflow-x:hidden;overflow-x:clip}
body{margin:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;background:var(--bg) var(--grain);color:var(--fg);
  font:400 16px/1.5 var(--font);-webkit-font-smoothing:antialiased;overflow-x:hidden;overflow-x:clip}
h1,h2,p{margin:0}
a{color:inherit}
img{display:block;max-width:100%}
button,input{font:inherit;color:inherit}
[hidden]{display:none!important}
:focus-visible{outline:2px solid var(--fg);outline-offset:3px;border-radius:8px}
::selection{background:var(--fg);color:var(--bg)}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}

.wordmark{display:inline-flex;text-decoration:none;color:var(--fg)}
.wordmark svg{display:block;width:${M.wordmarkEms}em;height:${M.wordmarkHeightEms}em;fill:currentColor}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:.5em;min-height:48px;padding:0 20px;border:1px solid var(--line-strong);
  border-radius:12px;font:500 15px/1 var(--font);text-decoration:none;cursor:pointer;white-space:nowrap;transition:background-color .15s ease,opacity .15s ease}
.btn.primary{background:var(--fg);color:var(--bg);border-color:var(--fg)}
.btn.primary:hover{opacity:.85}
.btn.ghost{background:transparent;color:var(--fg)}
.btn.ghost:hover{background:var(--fill-strong)}
.foot{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:0 6px;padding:12px 16px calc(${px(M.footerBottom)} + env(safe-area-inset-bottom));
  font:400 ${px(M.footerText)}/1.3 var(--font);color:var(--muted)}
.foot>a,.foot>span{display:inline-flex;align-items:center;min-height:${px(M.footerLink)};padding:0 ${px(M.footerLinkPadding)}}
.foot .wordmark{font-size:20px;color:var(--fg)}
.foot a{text-underline-offset:3px}
.foot a:hover{color:var(--fg)}

/* The still light is blended so it barely lifts the black vinyl but makes each speck of dust glint as
   it passes: that is what shows the vinyl turning, not just the label. Without the script the platter
   turns by CSS; with it, scripts.ts takes over (.live) and sets --lean-x and --lean-y. */
.disc{position:relative;isolation:isolate;aspect-ratio:1;border-radius:50%;cursor:pointer;-webkit-tap-highlight-color:transparent;
  background:
    radial-gradient(circle closest-side,${VINYL_BANDS}),
    repeating-radial-gradient(circle closest-side,var(--groove) 0 ${px(RECORD.grooveWidth)},transparent ${px(RECORD.grooveWidth)} ${px(RECORD.grooveEvery)}),
    var(--vinyl);
  box-shadow:inset 0 0 0 ${px(RECORD.rim)} var(--rim)}
.disc::after{content:"";position:absolute;inset:${pc((1 - RECORD.spindle) / 2)};border-radius:50%;background:var(--vinyl)}
.platter{position:absolute;inset:0;border-radius:50%;animation:spin ${s(60_000 / RULES.turnsAtRest)} linear infinite}
.platter.live{animation:none}
.dust{position:absolute;inset:0;width:100%;height:100%}
.sheen{position:absolute;inset:0;border-radius:50%;pointer-events:none;mix-blend-mode:color-dodge;
  background:conic-gradient(from ${RECORD.sheenStart}deg,${SHEEN_STOPS});
  -webkit-mask:${SHEEN_RING};
  mask:${SHEEN_RING}}
.disc-label{position:absolute;inset:${pc((1 - RECORD.label) / 2)};width:${pc(RECORD.label)};height:${pc(RECORD.label)};border-radius:50%;object-fit:cover;background:var(--label)}
@media (prefers-reduced-motion:reduce){.platter{animation:none}}
@keyframes spin{to{transform:rotate(360deg)}}
.lbl-bg{fill:var(--label)}
.lbl-line{fill:none;stroke:var(--label-ink);stroke-width:${RECORD.labelLineStroke};stroke-linecap:round}
.lbl-ring{fill:none;stroke:var(--label-ink);stroke-width:${RECORD.labelRingStroke};opacity:${RECORD.labelRingOpacity}}
/* Where the big record can pass under something, that thing has a solid fill, so black type never
   lands on the black record. The page lets clicks through to it where nothing else is, so it can still
   be set turning. --d is its size, --x and --y its top left corner. A message page on a phone or a
   narrow window: under the message, a third of it off the right edge. Wide or landscape: beside it. */
body{--d:max(280px,min(130vw,760px,100dvh - 340px));--x:calc(100vw - var(--d)*.7);--y:calc(100dvh - 64px - var(--d))}
.landing,.plain,.hero{pointer-events:none}
.wrap>*,.hero>*,.message>*,.foot>*{pointer-events:auto}
.deck{position:fixed;z-index:-1;left:var(--x);top:var(--y);width:var(--d);height:var(--d);pointer-events:none;
  transition:transform .6s ${CURVES.move}}
.deck .disc{width:100%;height:100%;pointer-events:auto;animation:enter ${s(T.launch)} ${s(T.launchDelay)} ${CURVES.move} backwards;
  transform:perspective(1600px) rotateX(var(--lean-x,0deg)) rotateY(var(--lean-y,0deg))}
@keyframes enter{from{transform:translateX(100vw)}}
.plain .foot>a{border-radius:999px;background:var(--paper)}
.plain .foot{justify-content:flex-start}
/* The landing page's way to Settings, where the boppin apps have theirs. Solid, as the record passes under that corner. */
.settings-button{position:absolute;z-index:1;top:max(16px,env(safe-area-inset-top));right:max(16px,env(safe-area-inset-right));pointer-events:auto}
@media (min-width:880px){.settings-button{top:24px;right:24px}}
@media (max-width:879px) and (orientation:portrait){
  /* Lift the message so it sits on the record's top edge. */
  .plain .message{align-content:start;padding-top:max(24px,calc(var(--y) - 300px))}
}
@media (min-width:880px),(orientation:landscape){
  .plain{--d:min(112vh,1080px);--x:calc(50vw + 190px);--y:calc(58vh - var(--d)/2)}
}

/* The landing page's wide page: the box in the middle of the window, beside the record. */
@media ${WIDE_PAGE}{
  .landing{--d:min(112vh,1080px);--x:calc(50vw + 190px);--y:calc(58vh - var(--d)/2)}
  /* The room the landing page's footer took before Settings held its links, so the box stays where it was. */
  .landing .wrap{padding-bottom:calc(86px + env(safe-area-inset-bottom))}
}
/* The phone's pick, in the 600 px column: the box on the page's bottom line, across the record's lower
   edge, running past the column's right edge; the Suggestions and a refusal's note above it, in the room
   up to the top row, the best match next to the box. --rest-height is the window's height and
   --rest-inset the bottom safe area, read at rest by the keyboard's script (first-screen.ts), as a
   keyboard changes both; without it the page's own. While a keyboard is up (.keyboard-up, --keyboard its
   height) the box rides 8 px above it and the wordmark shrinks into the top row; the record stays.
   --pan is how far the browser panned the view over the page for the keyboard, which the page follows. */
@media ${PHONES_PICK}{
  .landing{--h:var(--rest-height,100dvh);--rest:calc(${px(M.restGap)} + var(--rest-inset,env(safe-area-inset-bottom,0px)));--box-top:calc(var(--h) - var(--rest) - ${px(M.pasteBoxHeight)});
    --top-row:calc(max(16px,env(safe-area-inset-top)) + ${px(M.topRow)});--ride:.28s ${CURVES.move};--wordmark-move:${s(T.wordmarkMove)} ${CURVES.move};
    --room:calc(var(--box-top) - ${px(M.suggestionsGap)} - var(--top-row));
    --d:max(${px(M.recordAtRestLeast)},min(${px(M.recordAtRestMost)},130vw,var(--box-top) + ${px(M.recordUnderBox)} - ${M.recordAtRestClearAbove}));
    --x:calc(50vw + min(${px(M.column / 2)},50vw) - var(--d)*${M.recordAtRestShown});--y:calc(var(--box-top) + ${px(M.recordUnderBox)} - var(--d))}
  .landing .wrap{justify-content:flex-start;min-height:var(--h);padding:0 ${px(M.columnPadding)} var(--rest)}
  .landing .hero{margin-top:${M.wordmarkAtRestPlace};transition:margin-top var(--wordmark-move)}
  .landing .hero .wordmark{transition:font-size var(--wordmark-move)}
  .landing .convert{margin-top:auto;transition:transform var(--ride)}
  .landing .suggest,.landing .convert>.error{position:absolute;z-index:10;left:0;right:0;top:auto;bottom:calc(100% + ${px(M.suggestionsGap)});margin:0;max-height:var(--room);
    overflow-y:auto;overscroll-behavior:contain}
  /* Drawn upward, read downward: the best match stays first in the page. */
  .landing .suggest,.landing .suggest ul{display:flex;flex-direction:column-reverse}
  .keyboard-up{--room:calc(var(--box-top) + var(--rest) - var(--keyboard) - ${px(M.keyboardGap + M.suggestionsGap)} - var(--top-row))}
  .keyboard-up .hero{margin-top:calc(max(16px,env(safe-area-inset-top)) + 4px)}
  .keyboard-up .hero .wordmark{font-size:calc(${px(M.wordmarkInTopRow)} / ${M.wordmarkEms})}
  .keyboard-up .convert{transform:translateY(calc(var(--rest) - var(--keyboard) - ${px(M.keyboardGap)}))}
  .keyboard-up .wrap,.keyboard-up .settings-button,.keyboard-up .deck{translate:0 var(--pan,0px)}
  /* The wait (.record-waits, set by the Paste box's script while it holds the box): the record rises to the
     middle of the window, as big and as high as it is in the Bop page's sleeve (.bop-page-wrap, .cover and
     .cover .disc below): 94% of the cover, 3% inside its top edge. In one column the cover is 76% of the
     column, at most 300 px, under the page's 28 px padding, where the Bop page runs past the window as it
     does on a phone; there the record waits just under the top row instead, clear of the shrunk wordmark.
     A refusal takes the class off, and the record goes back from wherever it is. */
  .landing{--cover:min((min(100vw,${px(M.bopPage)}) - ${px(2 * M.bopPagePaddingHorizontal)})*${M.sleeveShare},${px(M.sleeveMost)});--wait-d:calc(var(--cover)*${M.recordInSleeve});
    --wait-y:max(${px(M.bopPagePaddingTop)} + var(--cover)*${M.recordInSleeveInset},var(--top-row) + 8px)}
  /* Two columns: the cover is half of what the columns' gap and the page's padding leave, at most 400 px,
     its middle halfway down what the footer leaves, or down a page 694 px high where the window is lower. */
  @media (min-width:${px(M.twoColumnsFrom)}){
    .landing{--cover:min(${px(M.twoColumnsColumn)},(min(100vw,${px(M.twoColumns)}) - ${px(M.twoColumnsGap + 2 * M.twoColumnsPaddingHorizontal)})/2);
      --wait-y:calc(${px(M.twoColumnsPaddingTop)} + (max(100dvh,694px) - 134px)/2 - var(--wait-d)/2)}
  }
  .landing .deck{--rise:${s(T.rise)} ${CURVES.move};transition:left var(--rise),top var(--rise),width var(--rise),height var(--rise)}
  .record-waits .deck{left:calc(50% - var(--wait-d)/2);top:var(--wait-y);width:var(--wait-d);height:var(--wait-d)}
  .record-waits .hero{margin-top:calc(max(16px,env(safe-area-inset-top)) + 4px)}
  .record-waits .hero .wordmark{font-size:calc(${px(M.wordmarkInTopRow)} / ${M.wordmarkEms})}
}
/* A page the browser brings back shows at rest at once. */
.at-once *{transition:none!important}
/* A phone held sideways: the top row hides while the keyboard is up, so the box and a Suggestion still fit.
   Only the phone's pick has .keyboard-up, so the media query needs no pointer: "not all and" would negate this one whole. */
@media (orientation:landscape) and (max-height:600px){
  .keyboard-up{--top-row:calc(env(safe-area-inset-top) + 8px)}
  .keyboard-up .settings-button,.keyboard-up .hero{visibility:hidden}
}

.wrap{flex:1;width:100%;max-width:${px(M.column)};margin:0 auto;padding:40px ${px(M.columnPadding)} 16px;display:flex;flex-direction:column;justify-content:center}
.hero{text-align:center}
.hero .wordmark{font-size:calc(${M.wordmarkAtRest} / ${M.wordmarkEms})}
.convert{margin-top:32px}
/* The fill is solid, as the record can pass under the box. Its edge is inside its height. */
.field{display:flex;align-items:center;gap:8px;padding:${px(M.pasteBoxPadding - M.pasteBoxEdge)};background:var(--grain) var(--paste-box-fill);border:${px(M.pasteBoxEdge)} solid var(--paste-box-edge);
  border-radius:${px(M.pasteBoxRadius)};transition:border-color .15s ease}
.field:focus-within{border-color:var(--paste-box-focused-edge)}
.field input{flex:1;min-width:0;height:${px(M.pasteBoxField)};padding:0 6px 0 ${px(M.pasteBoxTextInset)};border:0;background:transparent;font-size:${px(M.pasteBoxText)};outline:none;text-overflow:ellipsis}
.field input::placeholder{color:var(--muted);opacity:1}
.field .clear{display:none;flex:none;align-items:center;justify-content:center;width:${px(M.clearButton)};height:${px(M.clearButton)};margin-left:-6px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--clear-glyph);cursor:pointer}
.field .clear:hover{color:var(--fg);background:var(--fill-strong)}
/* The Paste box's script shows the clear button by the wait's rule: once the box holds text, never during a wait. */
.clearable .field .clear{display:flex}
.field .btn.primary{min-height:${px(M.pasteBoxField)};padding:0 26px;font-size:16px;font-weight:600}
.busy .field input{color:var(--muted);cursor:progress}
.error{margin-top:${px(M.suggestionsGap)};padding:${px(M.notePaddingVertical)} ${px(M.notePaddingHorizontal)};border-radius:${px(M.noteRadius)};border:${px(M.noteEdge)} solid var(--refusal-note-edge);
  background:var(--paper);font-size:${px(M.noteText)};line-height:1.45;text-align:center;animation:note-in ${s(T.noteFadeIn)} ease-out}
@keyframes note-in{from{opacity:0}}
.error p{margin:0}
.error .try-again{margin-top:${px(M.tryAgainGap)};min-height:${px(M.tryAgain)};padding:0 ${px(M.tryAgainPaddingHorizontal)};border:${px(M.tryAgainEdge)} solid var(--try-again-edge);border-radius:${px(M.buttonRadius)};font-size:${px(M.tryAgainText)}}
/* No answer: Try again alone. */
.error.alone .try-again{margin-top:0}

/* The Suggestions are a panel floating by the box (under it here, above it on the phone's pick), over
   whatever is there, so nothing on the page moves, and solid, as the record can pass under it. The highlighted row is what Enter picks,
   and hovering moves it. */
.convert{position:relative}
.suggest{position:absolute;top:100%;left:0;right:0;z-index:10;margin-top:${px(M.suggestionsGap)};padding:${px(M.suggestionsPadding)};background:var(--paper);
  border:${px(M.suggestionsEdge)} solid var(--suggestions-edge);border-radius:${px(M.suggestionsRadius)};overflow-y:auto;overscroll-behavior:contain}
.suggest ul{list-style:none;margin:0;padding:0}
.song{display:flex;align-items:center;gap:${px(M.suggestionRowGap)};width:100%;min-height:${px(M.suggestionRow)};padding:${px(M.suggestionRowPaddingVertical)} ${px(M.suggestionRowPaddingHorizontal)};
  border-radius:${px(M.suggestionRowRadius)};cursor:pointer;-webkit-tap-highlight-color:transparent}
.song.on{background:var(--highlighted-row)}
.song:active{background:var(--pressed-row)}
.link-mark{display:flex;align-items:center;justify-content:center;color:var(--fg)}
.suggest .note{padding:${px(M.suggestionsNotePaddingVertical)} ${px(M.suggestionsNotePaddingHorizontal)};font-size:${px(M.suggestionsNote)};line-height:${M.suggestionsNoteLineHeight};color:var(--muted);text-align:center}
.suggest .note.finding::after{content:"";display:inline-block;width:${px(M.spinner)};height:${px(M.spinner)};margin-left:10px;vertical-align:-2px;border:${px(M.spinnerStroke)} solid currentColor;
  border-right-color:transparent;border-radius:50%;animation:spin .7s linear infinite}
/* While a Suggestion's cover loads, the empty sleeve; with none, or where it failed, the drawn record. */
.song-cover{flex:none;width:${px(M.suggestionCover)};height:${px(M.suggestionCover)};border-radius:${px(M.suggestionCoverRadius)};object-fit:cover;background:var(--cover-sleeve)}
.song-cover.drawn{background:${EMPTY_SLEEVE_DRAWING}}
.song-text{display:grid;min-width:0}
.song-title,.song-artist,.song-album{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.song-title{font-size:${px(M.suggestionTitle)};font-weight:600;line-height:${M.suggestionTitleLineHeight};letter-spacing:${M.suggestionTitleTracking}em}
.song-artist{font-size:${px(M.suggestionArtist)};line-height:${M.suggestionArtistLineHeight};color:var(--muted)}
.song-album{font-size:${px(M.suggestionAlbum)};line-height:${M.suggestionArtistLineHeight};color:var(--muted);font-style:italic}

@media (max-width:519px){
  .landing .convert:not(.scripted) .field{flex-wrap:wrap}
  .landing .field input{flex-basis:60%}
  .landing .field .btn.primary{flex:1 0 100%;min-height:54px}
}

.bop-page-wrap{flex:1;width:100%;max-width:${px(M.bopPage)};margin:0 auto;padding:${px(M.bopPagePaddingTop)} ${px(M.bopPagePaddingHorizontal)} ${px(M.bopPagePaddingBottom)};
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
}

.message{flex:1;display:grid;place-content:center;justify-items:center;gap:12px;padding:40px 24px;text-align:center}
.message .wordmark{font-size:56px;margin-bottom:8px}
.message h1{font-size:26px;font-weight:600;letter-spacing:-.02em;line-height:1.2}
.message p{color:var(--muted);max-width:34ch}
.message .btn{margin-top:12px}

/* Settings is the boppin apps' grouped list: rows start at 52 px with 17 px type. "Open links in" unfolds in place. */
.settings{flex:1;width:100%;max-width:600px;margin:0 auto;padding:16px 20px 32px}
.settings .back{margin-left:-4px}
.group{margin-top:20px;border:1px solid var(--line-strong);border-radius:14px;overflow:hidden}
.row{display:flex;align-items:center;gap:14px;min-height:52px;padding:8px 16px;font-size:17px;line-height:1.25;color:var(--fg);text-decoration:none;cursor:pointer;
  transition:background-color .15s ease}
.row:hover{background:var(--highlighted-row)}
.row:active{background:var(--pressed-row)}
.row:focus-visible{outline-offset:-2px;border-radius:14px}
.group>.row+.row{border-top:1px solid var(--line)}
.row .name{flex:1;min-width:0;overflow-wrap:anywhere}
.row .value{flex:none;color:var(--muted)}
.row .end{flex:none;width:18px;height:18px;margin-left:-6px;color:var(--muted);transition:transform .2s ease}
.row .ic{flex:none;color:var(--fg)}
.row .tick{flex:none;width:20px;height:20px}
.row[aria-current] .name{font-weight:600}
.open-links summary{list-style:none}
.open-links summary::-webkit-details-marker{display:none}
.open-links[open] summary{background:var(--fill)}
.open-links[open] .folds{transform:rotate(180deg)}
.open-links ul{margin:0;padding:0;list-style:none;border-top:1px solid var(--line)}
.open-links li+li{border-top:1px solid var(--line)}
/* The card for the boppin app ends the page: the icon beside its title and line, its store buttons sharing a line under them. */
.app-card{margin-top:20px;padding:16px;border:1px solid var(--line-strong);border-radius:14px;display:grid;grid-template-columns:56px minmax(0,1fr);gap:2px 14px;align-items:center}
.app-card .icon{grid-row:1/span 2;display:block;width:56px;height:56px;border-radius:13px;border:1px solid var(--line-strong)}
.app-card h2{align-self:end;font-size:19px;font-weight:600;letter-spacing:-.01em;line-height:1.25}
.app-card p{align-self:start;font-size:15px;line-height:1.35;color:var(--muted)}
.app-card .stores{grid-column:1/-1;display:flex;gap:8px;margin-top:12px}
.app-card .btn{flex:1;padding:0 14px}
.app-card .btn svg{flex:none}
.app-card .test-steps{grid-column:1/-1;margin-top:10px;font-size:14px;line-height:1.45;color:var(--muted)}
.app-card .test-steps a{color:var(--fg);font-weight:600;text-underline-offset:3px}
@media (min-width:880px){.settings{padding-top:40px}}

.doc-wrap{flex:1;width:100%;max-width:680px;margin:0 auto;padding:40px 20px 24px}
.doc-wrap .wordmark{font-size:40px;margin-bottom:28px}
.doc-wrap h1{font-size:32px;font-weight:600;letter-spacing:-.02em;line-height:1.2}
.doc-wrap h2{margin:36px 0 0;font-size:21px;font-weight:600;letter-spacing:-.01em;line-height:1.3}
.doc-wrap h3{margin:24px 0 0;font-size:17px;font-weight:600;line-height:1.35}
.doc-wrap p,.doc-wrap ul{margin:10px 0 0;line-height:1.6}
.doc-wrap ul{padding-left:1.25em}
.doc-wrap li+li{margin-top:6px}
.doc-wrap a{text-underline-offset:3px}
.doc-wrap code{font:400 .92em/1 var(--mono);padding:1px 5px;border-radius:6px;background:var(--fill-strong)}
.doc-wrap .updated{margin-top:6px;font-size:14px;color:var(--muted)}

/* A refusal's note still fades in: a fade moves nothing. */
@media (prefers-reduced-motion:reduce){*:not(.error),*::before,*::after{animation:none!important}*,*::before,*::after{transition:none!important}}
`;
