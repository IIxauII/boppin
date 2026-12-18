import { RECORD as LOOK } from "../look";
import { TURNTABLE } from "../turntable";
import type { CarriedRecord } from "./carried-record";

const LEAN = 6;
const NUDGE = 3;
const NUDGE_MAX = 14;

export interface Record {
  /** At the wait's speed, or back at the speed it has otherwise. */
  readonly wait: (waiting: boolean) => void;
}

type Dusty = HTMLCanvasElement & { drawnFor?: number };

// At most 1200 pixels across, so a big record on a sharp screen holds no huge bitmap for a few hundred specks.
function drawDust(canvas: Dusty): void {
  const size = (canvas.parentNode as HTMLElement).offsetWidth;
  if (!size) return;
  canvas.drawnFor = size;
  const ratio = Math.min(2, window.devicePixelRatio || 1, 1200 / size);
  canvas.width = canvas.height = Math.round(size * ratio);
  const c = canvas.getContext("2d");
  if (!c) return;
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  let seed: number = LOOK.dustSeed;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = size / 2;
  const inner = r * LOOK.dustInner;
  const outer = r * LOOK.dustOuter;
  c.fillStyle = c.strokeStyle = getComputedStyle(canvas).getPropertyValue("--dust").trim();
  const radius = inner + (LOOK.scratchPlace + rand() * LOOK.scratchPlaceRange) * (outer - inner);
  const start = rand() * Math.PI * 2;
  c.globalAlpha = LOOK.scratchOpacity;
  c.lineWidth = LOOK.scratchWidth;
  c.beginPath();
  c.arc(r, r, radius, start, start + LOOK.scratchLength + rand() * LOOK.scratchLengthRange);
  c.stroke();
  const specks = Math.round((Math.PI * (outer * outer - inner * inner)) / LOOK.dustArea);
  for (let i = 0; i < specks; i++) {
    const d = Math.sqrt(inner * inner + rand() * (outer * outer - inner * inner));
    const a = rand() * Math.PI * 2;
    c.globalAlpha = LOOK.speckOpacity + rand() * LOOK.speckOpacityRange;
    c.beginPath();
    c.arc(
      r + d * Math.cos(a),
      r + d * Math.sin(a),
      LOOK.speckRadius + rand() ** LOOK.speckRadiusPower * LOOK.speckRadiusRange,
      0,
      Math.PI * 2,
    );
    c.fill();
  }
}

const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
const clamp = (n: number, most: number) => Math.max(-most, Math.min(most, n));

interface Turning {
  readonly kick: () => void;
  readonly carry: (carried: CarriedRecord) => void;
}

// The turning is one Web Animation of one turn a minute, so its playbackRate is the speed in rpm, and the browser keeps
// the angle when the rate changes.
function turn(holder: HTMLElement, platter: HTMLElement, isWaiting: () => boolean): Turning {
  const canvas: Dusty = document.createElement("canvas");
  canvas.className = "dust";
  platter.prepend(canvas);
  drawDust(canvas);
  let redraw = 0;
  if ("ResizeObserver" in window)
    new ResizeObserver(() => {
      clearTimeout(redraw);
      if (platter.offsetWidth !== canvas.drawnFor) redraw = window.setTimeout(() => drawDust(canvas), 150);
    }).observe(platter);

  platter.classList.add("live");
  const spin = platter.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], {
    duration: 60_000,
    iterations: Infinity,
  });
  let hovered = false;
  const target = () =>
    TURNTABLE.turnsPerMinute({ waiting: isWaiting(), tapped: holder.classList.contains("spinning"), hovered });
  let speed = target();
  let push = 0;
  let raf = 0;
  let last = 0;
  let leanX = 0;
  let leanY = 0;
  let toX = 0;
  let toY = 0;
  let lastAngle: number | null = null;
  spin.playbackRate = speed;

  function kick(): void {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(step);
  }
  function step(now: number): void {
    const dt = Math.min(LOOK.speedStepMost / 1000, (now - last) / 1000);
    const goal = target();
    last = now;
    speed += (goal - speed) * ease(dt, (goal > speed ? LOOK.speedUp : LOOK.speedDown) / 1000);
    push -= push * ease(dt, 1.4);
    leanX += (toX - leanX) * ease(dt, 0.22);
    leanY += (toY - leanY) * ease(dt, 0.22);
    const settled =
      Math.abs(goal - speed) < 0.02 && Math.abs(push) < 0.02 && Math.abs(toX - leanX) + Math.abs(toY - leanY) < 0.01;
    if (settled) {
      speed = goal;
      push = 0;
      leanX = toX;
      leanY = toY;
    }
    spin.playbackRate = speed + push;
    if (leanX || leanY) {
      holder.style.setProperty("--lean-x", `${leanX.toFixed(2)}deg`);
      holder.style.setProperty("--lean-y", `${leanY.toFixed(2)}deg`);
    } else {
      holder.style.removeProperty("--lean-x");
      holder.style.removeProperty("--lean-y");
    }
    raf = settled ? 0 : requestAnimationFrame(step);
  }

  holder.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "mouse") return;
    hovered = true;
    lastAngle = null;
    kick();
  });
  holder.addEventListener("pointerleave", () => {
    hovered = false;
    toX = toY = 0;
    lastAngle = null;
    kick();
  });
  holder.addEventListener("pointermove", (event) => {
    if (!hovered) return;
    // The pointer can be past the sleeve's edge, over the slid-out record.
    const box = holder.getBoundingClientRect();
    const round = platter.getBoundingClientRect();
    toX = -clamp(((event.clientY - box.top) / box.height) * 2 - 1, 1) * LEAN;
    toY = clamp(((event.clientX - box.left) / box.width) * 2 - 1, 1) * LEAN;
    // The platter's bounding box grows as it turns, so only its centre is read from it.
    const dx = event.clientX - (round.left + round.width / 2);
    const dy = event.clientY - (round.top + round.height / 2);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const width = platter.offsetWidth;
    if (lastAngle !== null && dx * dx + dy * dy > width * width * 0.04) {
      let turned = angle - lastAngle;
      if (turned > 180) turned -= 360;
      else if (turned < -180) turned += 360;
      push = clamp(push + (turned / 90) * NUDGE, NUDGE_MAX);
    }
    lastAngle = angle;
    kick();
  });
  return {
    kick,
    carry({ at, rpm }) {
      if (typeof at === "number") spin.currentTime = at;
      if (typeof rpm !== "number") return;
      speed = rpm;
      spin.playbackRate = speed;
      kick();
    },
  };
}

export function turnRecords(): Record {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches || !("animate" in Element.prototype);
  let waiting = false;
  const turning: Turning[] = [];
  for (const holder of document.querySelectorAll<HTMLElement>("[data-spin]")) {
    const disc = holder.classList.contains("disc") ? holder : holder.querySelector(".disc");
    const platter = disc?.querySelector<HTMLElement>(".platter");
    const turned = platter && !still ? turn(holder, platter, () => waiting) : null;
    if (turned) turning.push(turned);
    holder.addEventListener("click", () => {
      holder.classList.toggle("spinning");
      turned?.kick();
    });
  }
  window.carryRecord = (carried) => {
    for (const { carry } of turning) carry(carried);
  };
  if (window.carriedRecord) window.carryRecord(window.carriedRecord);
  return {
    wait(now) {
      waiting = now;
      for (const { kick } of turning) kick();
    },
  };
}
