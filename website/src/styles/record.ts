import { CURVES, EMPTY_SLEEVE, RECORD_DRAWING, TIMES as T } from "../rules/look";
import { pc, s } from "./css";

const SOFT = 0.005;
/** At closest-side a stop at 40% draws a circle 40% of the box across, so shares of the diameter are the stops. */
export const EMPTY_SLEEVE_DRAWING =
  `radial-gradient(circle closest-side,var(--empty-sleeve-record) 0 ${pc(EMPTY_SLEEVE.spindle)},var(--empty-sleeve-label) ${pc(EMPTY_SLEEVE.spindle + SOFT)} ${pc(EMPTY_SLEEVE.label)},` +
  `var(--empty-sleeve-record) ${pc(EMPTY_SLEEVE.label + SOFT)} ${pc(EMPTY_SLEEVE.record)},transparent ${pc(EMPTY_SLEEVE.record + SOFT)}),var(--empty-sleeve-ground)`;

export const RECORD_STYLES = `${RECORD_DRAWING}
body{--d:max(280px,min(130vw,760px,100dvh - 340px));--x:calc(100vw - var(--d)*.7);--y:calc(100dvh - 64px - var(--d))}
/* Clicks go through the page to the record behind it, so it can still be set turning. */
.landing,.plain,.hero{pointer-events:none}
.wrap>*,.hero>*,.message>*,.foot>*{pointer-events:auto}
.deck{position:fixed;z-index:-1;left:var(--x);top:var(--y);width:var(--d);height:var(--d);pointer-events:none;
  transition:transform .6s ${CURVES.move}}
.deck .disc{width:100%;height:100%;pointer-events:auto;animation:enter ${s(T.launch)} ${s(T.launchDelay)} ${CURVES.move} backwards;
  transform:perspective(1600px) rotateX(var(--lean-x,0deg)) rotateY(var(--lean-y,0deg))}
@keyframes enter{from{transform:translateX(100vw)}}
.plain .foot>a{border-radius:999px;background:var(--paper)}
.plain .foot{justify-content:flex-start}
.settings-button{position:absolute;z-index:1;top:max(16px,env(safe-area-inset-top));right:max(16px,env(safe-area-inset-right));pointer-events:auto}
@media (min-width:880px){.settings-button{top:24px;right:24px}}
@media (max-width:879px) and (orientation:portrait){
  .plain .message{align-content:start;padding-top:max(24px,calc(var(--y) - 300px))}
}
@media (min-width:880px),(orientation:landscape){
  .plain{--d:min(112vh,1080px);--x:calc(50vw + 190px);--y:calc(58vh - var(--d)/2)}
}`;
