import { MEASURES as M, TIMES as T } from "../look";
import { px, s } from "./css";
import { EMPTY_SLEEVE_DRAWING } from "./record";

/** The landing page's column, its Paste box, a refusal's note and the Suggestions. */
export const PASTE_BOX_STYLES = `.wrap{flex:1;width:100%;max-width:${px(M.column)};margin:0 auto;padding:40px ${px(M.columnPadding)} 16px;display:flex;flex-direction:column;justify-content:center}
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
}`;
