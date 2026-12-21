import type { Box } from "./paste-box";
import { widePage } from "./wide-page";

// A keyboard covers more px than this; a browser's toolbars coming and going cover less.
const KEYBOARD_AT_LEAST = 120;

let width = 0;
let height = 0;
let heightKnown = true;
let restScroll = 0;
let scrolledBack = false;

function drawInset(): HTMLElement {
  const inset = document.createElement("div");
  inset.style.cssText =
    "position:fixed;visibility:hidden;width:0;height:0;padding-bottom:env(safe-area-inset-bottom,0px)";
  document.body.append(inset);
  return inset;
}

function measureTurn(focused: boolean): void {
  if (innerWidth === width) return;
  width = innerWidth;
  // A turn with the keyboard up leaves no height to read without a keyboard, so the box rests until it loses focus.
  heightKnown = !focused;
  if (heightKnown) height = innerHeight;
  else document.body.style.removeProperty("--rest-height");
}

function measureRest(view: VisualViewport, inset: HTMLElement): void {
  if (heightKnown && (height - view.height >= KEYBOARD_AT_LEAST || height - innerHeight >= KEYBOARD_AT_LEAST)) return;
  if (!heightKnown || innerHeight > height) height = innerHeight;
  heightKnown = true;
  restScroll = scrollY;
  const { style } = document.body;
  style.setProperty("--rest-height", `${height}px`);
  // Read at rest, as safe-area-inset-bottom grows while the keyboard is up.
  style.setProperty("--rest-inset", getComputedStyle(inset).paddingBottom);
}

function rest(): void {
  scrolledBack = false;
  document.body.classList.remove("keyboard-up");
  document.body.style.removeProperty("--pan");
}

function ride(view: VisualViewport, covered: number): void {
  const { classList, style } = document.body;
  // Chrome may pan the view over a page that doesn't scroll, so the page is drawn that much lower.
  let pan = view.offsetTop;
  // Safari scrolls the page to centre a focused box, and right after the scroll back its offsetTop may still say the
  // scroll it undid.
  if (!scrolledBack && Math.round(scrollY) !== Math.round(restScroll)) {
    scrolledBack = true;
    window.scrollTo(0, restScroll);
    pan = 0;
  }
  style.setProperty("--pan", `${Math.max(0, pan)}px`);
  style.setProperty("--keyboard", `${covered}px`);
  classList.add("keyboard-up");
}

function place(view: VisualViewport, inset: HTMLElement, focused: boolean): void {
  // WebKit's innerWidth follows a pinch zoom, which is no turn of the phone.
  const zoomed = Math.abs(view.scale - 1) > 0.01;
  if (!zoomed) {
    measureTurn(focused);
    if (!focused) measureRest(view, inset);
  }
  // Not from innerHeight, which follows the page's scroll while the keyboard is up.
  const covered = height - view.height;
  if (focused && heightKnown && !zoomed && !widePage.matches && covered >= KEYBOARD_AT_LEAST) ride(view, covered);
  else rest();
}

// Safari ignores interactive-widget, so the page moves the box itself, as measured on an iPhone in Safari 26.4 (#255).
function rideTheKeyboard(input: HTMLInputElement, view: VisualViewport): void {
  width = innerWidth;
  height = innerHeight;
  restScroll = scrollY;
  const inset = drawInset();
  const viewChanged = (): void => {
    place(view, inset, document.activeElement === input);
  };
  // Not on pointerdown: a box that moved then lost the tap, and Safari reports the keyboard's full height as it starts
  // to rise.
  for (const moved of [view, window]) {
    moved.addEventListener("resize", viewChanged);
    moved.addEventListener("scroll", viewChanged);
  }
  input.addEventListener("blur", () => {
    place(view, inset, false);
  });
  place(view, inset, false);
}

export function startKeyboardRide({ input }: Box): void {
  if (widePage.matches) input.focus();
  if (window.visualViewport) rideTheKeyboard(input, window.visualViewport);
}
