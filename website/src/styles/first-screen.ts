import { PHONES_PICK, WIDE_PAGE } from "../rules/wide-page";
import { CURVES, MEASURES as M, TIMES as T } from "../rules/look";
import { px, s } from "./css";

export const FIRST_SCREEN_STYLES = `@media ${WIDE_PAGE}{
  .landing{--d:min(112vh,1080px);--x:calc(50vw + 190px);--y:calc(58vh - var(--d)/2)}
  /* 86 px is the room a footer would take, so the box sits as high as on a page that has one. */
  .landing .wrap{padding-bottom:calc(86px + env(safe-area-inset-bottom))}
}
/* --rest-height and --rest-inset are the window's height and bottom safe area that the keyboard's script
   (src/browser/keyboard-ride.ts) read at rest, as a keyboard changes both. */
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
  /* Drawn upward, so the best match is next to the box and still first in the page. */
  .landing .suggest,.landing .suggest ul{display:flex;flex-direction:column-reverse}
  .keyboard-up{--room:calc(var(--box-top) + var(--rest) - var(--keyboard) - ${px(M.keyboardGap + M.suggestionsGap)} - var(--top-row))}
  .keyboard-up .hero{margin-top:calc(max(16px,env(safe-area-inset-top)) + 4px)}
  .keyboard-up .hero .wordmark{font-size:calc(${px(M.wordmarkInTopRow)} / ${M.wordmarkEms})}
  .keyboard-up .convert{transform:translateY(calc(var(--rest) - var(--keyboard) - ${px(M.keyboardGap)}))}
  .keyboard-up .wrap,.keyboard-up .settings-button,.keyboard-up .deck{translate:0 var(--pan,0px)}
  /* The record waits as big and as high as it lies in the Bop page's sleeve, so this repeats the geometry of
     .bop-page-wrap, .cover and .cover .disc in src/styles/bop-page.ts. */
  .landing{--cover:min((min(100vw,${px(M.bopPage)}) - ${px(2 * M.bopPagePaddingHorizontal)})*${M.sleeveShare},${px(M.sleeveMost)});--wait-d:calc(var(--cover)*${M.recordInSleeve});
    --wait-y:max(${px(M.bopPagePaddingTop)} + var(--cover)*${M.recordInSleeveInset},var(--top-row) + 8px)}
  /* 134 px is the Bop page's vertical padding and footer, and 694 px its least height. */
  @media (min-width:${px(M.twoColumnsFrom)}){
    .landing{--cover:min(${px(M.twoColumnsColumn)},(min(100vw,${px(M.twoColumns)}) - ${px(M.twoColumnsGap + 2 * M.twoColumnsPaddingHorizontal)})/2);
      --wait-y:calc(${px(M.twoColumnsPaddingTop)} + (max(100dvh,694px) - 134px)/2 - var(--wait-d)/2)}
  }
  .landing .deck{--rise:${s(T.rise)} ${CURVES.move};transition:left var(--rise),top var(--rise),width var(--rise),height var(--rise)}
  .record-waits .deck{left:calc(50% - var(--wait-d)/2);top:var(--wait-y);width:var(--wait-d);height:var(--wait-d)}
  .record-waits .hero{margin-top:calc(max(16px,env(safe-area-inset-top)) + 4px)}
  .record-waits .hero .wordmark{font-size:calc(${px(M.wordmarkInTopRow)} / ${M.wordmarkEms})}
}
.at-once *{transition:none!important}
/* Only the phone's pick has .keyboard-up, so this leaves out its "not all and", which would negate the whole query. */
@media (orientation:landscape) and (max-height:600px){
  .keyboard-up{--top-row:calc(env(safe-area-inset-top) + 8px)}
  .keyboard-up .settings-button,.keyboard-up .hero{visibility:hidden}
}`;
