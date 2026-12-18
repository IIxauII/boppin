import { widePage } from "./wide-page";

// A keyboard covers more px than this; a browser's toolbars coming and going cover less.
const KEYBOARD_AT_LEAST = 120;

// Safari ignores interactive-widget, so the page moves the box itself, as measured on an iPhone in Safari 26.4 (#255).
export function rideTheKeyboard(form: HTMLFormElement): void {
  const input = form.elements.namedItem("url") as HTMLInputElement;
  if (widePage.matches) input.focus();
  if (window.visualViewport) ride(input, window.visualViewport);
}

function ride(input: HTMLInputElement, view: VisualViewport): void {
  const { body } = document;
  let width = innerWidth;
  let height = innerHeight;
  let heightKnown = true;
  let restScroll = scrollY;
  let scrolledBack = false;
  const inset = document.createElement("div");
  inset.style.cssText = "position:fixed;visibility:hidden;width:0;height:0;padding-bottom:env(safe-area-inset-bottom,0px)";
  body.append(inset);

  function place(focused: boolean): void {
    // WebKit's innerWidth follows a pinch zoom, which is no turn of the phone.
    const zoomed = Math.abs(view.scale - 1) > 0.01;
    // A turn with the keyboard up leaves no height to read without a keyboard, so the box rests until it loses focus.
    if (!zoomed && innerWidth !== width) {
      width = innerWidth;
      heightKnown = !focused;
      if (heightKnown) height = innerHeight;
      else body.style.removeProperty("--rest-height");
    }
    const noKeyboard = height - view.height < KEYBOARD_AT_LEAST && height - innerHeight < KEYBOARD_AT_LEAST;
    if (!zoomed && !focused && (!heightKnown || noKeyboard)) {
      if (!heightKnown || innerHeight > height) height = innerHeight;
      heightKnown = true;
      restScroll = scrollY;
      body.style.setProperty("--rest-height", `${height}px`);
      // Read at rest, as safe-area-inset-bottom grows while the keyboard is up.
      body.style.setProperty("--rest-inset", getComputedStyle(inset).paddingBottom);
    }
    // Not from innerHeight, which follows the page's scroll while the keyboard is up.
    const covered = height - view.height;
    if (!focused || !heightKnown || zoomed || widePage.matches || covered < KEYBOARD_AT_LEAST) {
      scrolledBack = false;
      body.classList.remove("keyboard-up");
      body.style.removeProperty("--pan");
      return;
    }
    // Chrome may pan the view over a page that doesn't scroll, so the page is drawn that much lower.
    let pan = view.offsetTop;
    // Safari scrolls the page to centre a focused box, and right after the scroll back its offsetTop may still say the
    // scroll it undid.
    if (!scrolledBack && Math.round(scrollY) !== Math.round(restScroll)) {
      scrolledBack = true;
      window.scrollTo(0, restScroll);
      pan = 0;
    }
    body.style.setProperty("--pan", `${Math.max(0, pan)}px`);
    body.style.setProperty("--keyboard", `${covered}px`);
    body.classList.add("keyboard-up");
  }

  const viewChanged = () => place(document.activeElement === input);
  // Not on pointerdown: a box that moved then lost the tap, and Safari reports the keyboard's full height as it starts
  // to rise.
  for (const moves of [view, window]) {
    moves.addEventListener("resize", viewChanged);
    moves.addEventListener("scroll", viewChanged);
  }
  input.addEventListener("blur", () => place(false));
  place(false);
}
