import { RECORD } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import { grey, type Ring, type SheenStop } from "../src/values.ts";
import { css } from "./common.ts";

const V = RECORD.values;
const s = (ms: number): string => `${ms / 1000}s`;
const px = (value: number): string => `${value}px`;
const pc = (share: number): string => `${Math.round(share * 10000) / 100}%`;

const VINYL_BANDS = [
  `var(--vinyl) ${pc(RECORD.grooveBands[0]?.fadeIn ?? 0)}`,
  ...RECORD.grooveBands.map(({ from, to, fadeOut }: Ring, index) => {
    const next = RECORD.grooveBands[index + 1];
    return `transparent ${pc(from)} ${pc(to)},var(--vinyl) ${pc(fadeOut)}${next === undefined ? "" : ` ${pc(next.fadeIn)}`}`;
  }),
].join(",");

const SHEEN_STOPS = RECORD.sheenStops
  .map(({ at, grey: channel, a }: SheenStop, index) => {
    const colour = css(grey(channel, a));
    if (index === 0) return `${colour} 0 ${pc(at)}`;
    return index === RECORD.sheenStops.length - 1 ? `${colour} ${pc(at)} 100%` : `${colour} ${pc(at)}`;
  })
  .join(",");
const SHEEN_RING = `radial-gradient(closest-side,transparent ${pc(RECORD.sheenRing.fadeIn)},#000 ${pc(RECORD.sheenRing.from)} ${pc(RECORD.sheenRing.to)},transparent ${pc(RECORD.sheenRing.fadeOut)})`;

/** The record as boppin.de and the Safari extension draw it, turning as it does at rest. */
export const RECORD_DRAWING = `.disc{position:relative;isolation:isolate;aspect-ratio:1;border-radius:50%;cursor:pointer;-webkit-tap-highlight-color:transparent;
  background:
    radial-gradient(circle closest-side,${VINYL_BANDS}),
    repeating-radial-gradient(circle closest-side,var(--groove) 0 ${px(V.grooveWidth.value)},transparent ${px(V.grooveWidth.value)} ${px(V.grooveEvery.value)}),
    var(--vinyl);
  box-shadow:inset 0 0 0 ${px(V.rim.value)} var(--rim)}
.disc::after{content:"";position:absolute;inset:${pc((1 - V.spindle.value) / 2)};border-radius:50%;background:var(--vinyl)}
.platter{position:absolute;inset:0;border-radius:50%;animation:spin ${s(60_000 / RULES.turnsAtRest.value)} linear infinite}
.platter.live{animation:none}
.dust{position:absolute;inset:0;width:100%;height:100%}
/* The blend barely lifts the black vinyl but makes passing dust glint, which is what shows the vinyl turning. */
.sheen{position:absolute;inset:0;border-radius:50%;pointer-events:none;mix-blend-mode:color-dodge;
  background:conic-gradient(from ${V.sheenStart.value}deg,${SHEEN_STOPS});
  -webkit-mask:${SHEEN_RING};
  mask:${SHEEN_RING}}
.disc-label{position:absolute;inset:${pc((1 - V.label.value) / 2)};width:${pc(V.label.value)};height:${pc(V.label.value)};border-radius:50%;object-fit:cover;background:var(--label)}
@media (prefers-reduced-motion:reduce){.platter{animation:none}}
@keyframes spin{to{transform:rotate(360deg)}}
.lbl-bg{fill:var(--label)}
.lbl-line{fill:none;stroke:var(--label-ink);stroke-width:${V.labelLineStroke.value};stroke-linecap:round}
.lbl-ring{fill:none;stroke:var(--label-ink);stroke-width:${V.labelRingStroke.value};opacity:${V.labelRingOpacity.value}}`;

const MIDDLE = V.labelUnits.value / 2;

export const RECORD_LABEL = {
  units: V.labelUnits.value,
  middle: MIDDLE,
  ring: V.labelRing.value,
  line: `M${MIDDLE} ${MIDDLE - V.labelLineFrom.value}v${V.labelLineFrom.value - V.labelLineTo.value}`,
};
