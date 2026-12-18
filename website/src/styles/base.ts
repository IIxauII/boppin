import { COLOUR_PROPERTIES, GRAIN, MEASURES as M } from "../look";
import { px } from "./css";

/** The paper grain's tile, in the ink of one scheme: black or white, as the look file names it. */
function grain(ink: string, strength: number): string {
  const channel = parseInt(ink.slice(1, 3), 16) / 255;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${GRAIN.tile}' height='${GRAIN.tile}'><filter id='n'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='${GRAIN.baseFrequency}' numOctaves='${GRAIN.octaves}' stitchTiles='stitch'/>` +
    `<feColorMatrix values='0 0 0 0 ${channel} 0 0 0 0 ${channel} 0 0 0 0 ${channel} ${strength} 0 0 0 -${(strength / GRAIN.offsetDivisor).toFixed(3)}'/></filter>` +
    `<rect width='${GRAIN.tile}' height='${GRAIN.tile}' filter='url(#n)'/></svg>`;
  return `url("data:image/svg+xml,${svg.replaceAll("<", "%3C").replaceAll(">", "%3E").replaceAll("#", "%23")}")`;
}

/** What every page has: the colours, the elements' defaults, the wordmark, the buttons and the footer. */
export const BASE_STYLES = `:root{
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
.foot a:hover{color:var(--fg)}`;
