import { CURVES, EMPTY_SLEEVE, RECORD, RULES, TIMES as T } from "../look";
import { pc, px, s } from "./css";

/** The record's vinyl: plain inside each band's fade in, grooves from its from to its to, plain again after its fade out. */
const VINYL_BANDS = [
  `var(--vinyl) ${pc(RECORD.grooveBands[0].fadeIn)}`,
  ...RECORD.grooveBands.map(({ from, to, fadeOut }, index) => {
    const next = RECORD.grooveBands[index + 1];
    return `transparent ${pc(from)} ${pc(to)},var(--vinyl) ${pc(fadeOut)}${next === undefined ? "" : ` ${pc(next.fadeIn)}`}`;
  }),
].join(",");

const SHEEN_STOPS = RECORD.sheenStops
  .map(({ at, colour }, index) => {
    if (index === 0) return `${colour} 0 ${pc(at)}`;
    return index === RECORD.sheenStops.length - 1 ? `${colour} ${pc(at)} 100%` : `${colour} ${pc(at)}`;
  })
  .join(",");
const SHEEN_RING = `radial-gradient(closest-side,transparent ${pc(RECORD.sheenRing.fadeIn)},#000 ${pc(RECORD.sheenRing.from)} ${pc(RECORD.sheenRing.to)},transparent ${pc(RECORD.sheenRing.fadeOut)})`;

const SOFT = 0.005;
/** The record drawn where a sleeve has no cover: a radial gradient at closest-side reads its diameters' shares as its stops. */
export const EMPTY_SLEEVE_DRAWING =
  `radial-gradient(circle closest-side,var(--empty-sleeve-record) 0 ${pc(EMPTY_SLEEVE.spindle)},var(--empty-sleeve-label) ${pc(EMPTY_SLEEVE.spindle + SOFT)} ${pc(EMPTY_SLEEVE.label)},` +
  `var(--empty-sleeve-record) ${pc(EMPTY_SLEEVE.label + SOFT)} ${pc(EMPTY_SLEEVE.record)},transparent ${pc(EMPTY_SLEEVE.record + SOFT)}),var(--empty-sleeve-ground)`;

/** The turning record, and where it lies behind the landing page and the message pages. */
export const RECORD_STYLES = `/* The still light is blended so it barely lifts the black vinyl but makes each speck of dust glint as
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
}`;
