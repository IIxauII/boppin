const LEAN = 6;

/** Whether a mouse is over the record, and how far the record leans to it, in degrees. */
export interface Pointer {
  readonly hovers: boolean;
  readonly leanX: number;
  readonly leanY: number;
}

export const AWAY: Pointer = { hovers: false, leanX: 0, leanY: 0 };

// The pointer can be past the sleeve's edge, over the slid-out record.
function lean(at: number, start: number, length: number): number {
  return Math.max(-1, Math.min(1, ((at - start) / length) * 2 - 1)) * LEAN;
}

function leanTo({ clientX, clientY }: PointerEvent, holder: HTMLElement): Pointer {
  const box = holder.getBoundingClientRect();
  return { hovers: true, leanX: -lean(clientY, box.top, box.height), leanY: lean(clientX, box.left, box.width) };
}

/** Where the pointer is round the record's middle, in degrees; near the middle a small move is a big turn. */
function roundTheMiddle({ clientX, clientY }: PointerEvent, platter: HTMLElement): { angle: number; near: boolean } {
  // The platter's bounding box grows as it turns, so only its centre is read from it.
  const box = platter.getBoundingClientRect();
  const x = clientX - (box.left + box.width / 2);
  const y = clientY - (box.top + box.height / 2);
  const width = platter.offsetWidth;
  return { angle: (Math.atan2(y, x) * 180) / Math.PI, near: x * x + y * y <= width * width * 0.04 };
}

function degreesBetween(from: number, to: number): number {
  const turned = to - from;
  if (turned > 180) return turned - 360;
  return turned < -180 ? turned + 360 : turned;
}

/** Tells of each move of the pointer, and by how many degrees it turned the record. */
export function followPointer(
  holder: HTMLElement,
  platter: HTMLElement,
  tell: (pointer: Pointer, degrees: number) => void,
): void {
  let pointer = AWAY;
  let lastAngle: number | null = null;
  const now = (next: Pointer) => {
    pointer = next;
    lastAngle = null;
    tell(pointer, 0);
  };
  holder.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") now({ ...pointer, hovers: true });
  });
  holder.addEventListener("pointerleave", () => {
    now(AWAY);
  });
  holder.addEventListener("pointermove", (event) => {
    if (!pointer.hovers) return;
    pointer = leanTo(event, holder);
    const { angle, near } = roundTheMiddle(event, platter);
    const degrees = lastAngle === null || near ? 0 : degreesBetween(lastAngle, angle);
    lastAngle = angle;
    tell(pointer, degrees);
  });
}
