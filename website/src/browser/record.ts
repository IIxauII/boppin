import { TURNTABLE } from "../rules/turntable";
import type { CarriedRecord } from "./carried-record";
import { closest } from "./closest";
import { layDust } from "./dust";
import { moved, nudged, type Motion } from "./record-motion";
import { AWAY, followPointer } from "./record-pointer";

interface Turning {
  /** Sees to it that the record gets to the speed and the lean it should have by now. */
  readonly kick: () => void;
  readonly carry: (carried: CarriedRecord) => void;
}

function platterIn(holder: HTMLElement): HTMLElement | null {
  const disc = holder.classList.contains("disc") ? holder : holder.querySelector(".disc");
  return disc?.querySelector<HTMLElement>(".platter") ?? null;
}

// The turning is one Web Animation of one turn a minute, so its playbackRate is the speed in rpm, and the browser keeps
// the angle when the rate changes.
function spinning(platter: HTMLElement): Animation {
  return platter.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], {
    duration: 60_000,
    iterations: Infinity,
  });
}

function leanBy(holder: HTMLElement, { leanX, leanY }: Motion): void {
  if (leanX !== 0 || leanY !== 0) {
    holder.style.setProperty("--lean-x", `${leanX.toFixed(2)}deg`);
    holder.style.setProperty("--lean-y", `${leanY.toFixed(2)}deg`);
  } else {
    holder.style.removeProperty("--lean-x");
    holder.style.removeProperty("--lean-y");
  }
}

function turn(holder: HTMLElement, platter: HTMLElement, waits: () => boolean): Turning {
  layDust(platter);
  platter.classList.add("live");
  const spin = spinning(platter);
  let pointer = AWAY;
  const speed = () =>
    TURNTABLE.turnsPerMinute({
      waiting: waits(),
      tapped: holder.classList.contains("spinning"),
      hovered: pointer.hovers,
    });
  let motion: Motion = { speed: speed(), push: 0, leanX: 0, leanY: 0 };
  let frame = 0;
  let last = 0;
  spin.playbackRate = motion.speed;

  const step = (now: number) => {
    const next = moved(motion, { speed: speed(), leanX: pointer.leanX, leanY: pointer.leanY }, now - last);
    last = now;
    ({ motion } = next);
    spin.playbackRate = motion.speed + motion.push;
    leanBy(holder, motion);
    frame = next.settled ? 0 : requestAnimationFrame(step);
  };
  const kick = () => {
    if (frame !== 0) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };

  followPointer(holder, platter, (next, degrees) => {
    pointer = next;
    motion = nudged(motion, degrees);
    kick();
  });
  holder.addEventListener("click", kick);
  return {
    kick,
    carry: ({ at, rpm }) => {
      if (typeof at === "number") spin.currentTime = at;
      if (typeof rpm !== "number") return;
      motion = { ...motion, speed: rpm };
      spin.playbackRate = rpm;
      kick();
    },
  };
}

function turnAll(waits: () => boolean): readonly Turning[] {
  if (!("animate" in Element.prototype) || matchMedia("(prefers-reduced-motion: reduce)").matches) return [];
  const records: Turning[] = [];
  for (const holder of document.querySelectorAll<HTMLElement>("[data-spin]")) {
    const platter = platterIn(holder);
    if (platter) records.push(turn(holder, platter, waits));
  }
  return records;
}

async function carryOver(records: readonly Turning[]): Promise<void> {
  const carried = await window.carriedRecord;
  if (carried) for (const { carry } of records) carry(carried);
}

/** Starts every record on the page and returns the function that says whether it turns for a wait. */
export function startRecord(): (waiting: boolean) => void {
  document.addEventListener("click", (event) => {
    closest(event, "[data-spin]")?.classList.toggle("spinning");
  });
  let waits = false;
  const records = turnAll(() => waits);
  void carryOver(records);
  return (waiting) => {
    waits = waiting;
    for (const { kick } of records) kick();
  };
}
