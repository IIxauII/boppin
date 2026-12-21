import { RECORD } from "../rules/look";

const FULL_TURN = Math.PI * 2;

/** The same numbers from 0 to 1 from the same seed, so the dust lies where it lay when the record is drawn again. */
function numbersFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = Math.imul(state + 0x6d2b79f5, 1);
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

interface Speck {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly opacity: number;
}

interface Dust {
  readonly scratch: { readonly radius: number; readonly start: number; readonly end: number };
  readonly specks: readonly Speck[];
}

/** The numbers are asked for in a fixed order: another order is other dust. */
function dustOn(size: number): Dust {
  const random = numbersFrom(RECORD.dustSeed);
  const middle = size / 2;
  const inner = middle * RECORD.dustInner;
  const outer = middle * RECORD.dustOuter;
  const radius = inner + (RECORD.scratchPlace + random() * RECORD.scratchPlaceRange) * (outer - inner);
  const start = random() * FULL_TURN;
  const end = start + RECORD.scratchLength + random() * RECORD.scratchLengthRange;
  const count = Math.round((Math.PI * (outer * outer - inner * inner)) / RECORD.dustArea);
  const specks = Array.from({ length: count }, () => {
    const fromMiddle = Math.sqrt(inner * inner + random() * (outer * outer - inner * inner));
    const angle = random() * FULL_TURN;
    return {
      x: middle + fromMiddle * Math.cos(angle),
      y: middle + fromMiddle * Math.sin(angle),
      opacity: RECORD.speckOpacity + random() * RECORD.speckOpacityRange,
      radius: RECORD.speckRadius + random() ** RECORD.speckRadiusPower * RECORD.speckRadiusRange,
    };
  });
  return { scratch: { radius, start, end }, specks };
}

function drawDust(canvas: HTMLCanvasElement, size: number): void {
  // At most 1200 pixels across, so a big record on a sharp screen holds no huge bitmap for a few hundred specks.
  const ratio = Math.min(2, window.devicePixelRatio || 1, 1200 / size);
  canvas.width = Math.round(size * ratio);
  canvas.height = canvas.width;
  const pen = canvas.getContext("2d");
  if (!pen) return;
  const { scratch, specks } = dustOn(size);
  const colour = getComputedStyle(canvas).getPropertyValue("--dust").trim();
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.strokeStyle = colour;
  pen.fillStyle = colour;
  pen.globalAlpha = RECORD.scratchOpacity;
  pen.lineWidth = RECORD.scratchWidth;
  pen.beginPath();
  pen.arc(size / 2, size / 2, scratch.radius, scratch.start, scratch.end);
  pen.stroke();
  for (const { x, y, radius, opacity } of specks) {
    pen.globalAlpha = opacity;
    pen.beginPath();
    pen.arc(x, y, radius, 0, FULL_TURN);
    pen.fill();
  }
}

export function layDust(platter: HTMLElement): void {
  const canvas = document.createElement("canvas");
  canvas.className = "dust";
  platter.prepend(canvas);
  let drawnFor = 0;
  let redraw = 0;
  const draw = () => {
    const size = platter.offsetWidth;
    if (size === 0) return;
    drawnFor = size;
    drawDust(canvas, size);
  };
  draw();
  if (!("ResizeObserver" in window)) return;
  new ResizeObserver(() => {
    clearTimeout(redraw);
    if (platter.offsetWidth !== drawnFor) redraw = setTimeout(draw, 150);
  }).observe(platter);
}
