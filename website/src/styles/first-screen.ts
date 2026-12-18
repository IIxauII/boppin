import { PHONES_PICK, WIDE_PAGE } from "../first-screen";
import { CURVES, MEASURES as M, TIMES as T } from "../look";
import { px, s } from "./css";

/** Where the landing page's parts are: on the wide page, and on the phone's pick at rest, over a keyboard and during a wait. */
export const FIRST_SCREEN_STYLES = `/* The landing page's wide page: the box in the middle of the window, beside the record. */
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
     .cover .disc in styles/bop-page.ts): 94% of the cover, 3% inside its top edge. In one column the cover is 76% of the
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
}`;
