/**
 * The landing page picks its layout by the pointer, not by width alone (#293): the wide page, the box
 * in the middle of the window, needs a mouse; every other screen gets the phone's pick, a touch
 * screen at any width included.
 */
export const WIDE_PAGE = "(min-width:880px) and (hover:hover) and (pointer:fine)";
export const PHONES_PICK = `not all and ${WIDE_PAGE}`;

/**
 * Goes after the Paste box's script, which defines `widePage` and runs the setup hook. On the phone's
 * pick the box rests on the page's bottom line, and this moves it up with a phone's keyboard.
 */
export const KEYBOARD_RIDE_SCRIPT = `// The keyboard ride, by the rules measured on an iPhone in Safari 26.4 (#255). The page gets no
// keyboard layout from the browser: Safari ignores interactive-widget, and without this script, or
// without visualViewport, the box stays low and the browser scrolls it into view.
// - Nothing moves before the box has focus: a box that moved on pointerdown lost the tap.
// - The move starts on a visualViewport report after focus: Safari reports the keyboard's full
//   height as it starts to rise, so nothing is guessed.
// - The keyboard's height is the window's height read at rest minus visualViewport.height:
//   innerHeight follows the page's scroll while the keyboard is up.
// - Safari scrolls the page to centre a focused box; it is scrolled back once per keyboard.
// - Chrome may pan the view over the page instead, which the page follows (--pan), as the prototype did.
// - safe-area-inset-bottom grows while the keyboard is up, so the inset read at rest is kept.
// - Blur ends it at once.
pasteBoxHooks.setup.push(function (form) {
  if (!form) return;
  if (widePage.matches) form.elements.url.focus();
  if (window.visualViewport) rideTheKeyboard(form, window.visualViewport);
});

// A keyboard is more than this; a browser's toolbars coming and going are less.
var KEYBOARD_AT_LEAST = 120;

function rideTheKeyboard(form, view) {
  var body = document.body, input = form.elements.url;
  var width = innerWidth, height = innerHeight, heightKnown = true, restScroll = scrollY, scrolledBack = false;
  var inset = document.createElement("div");
  inset.style.cssText = "position:fixed;visibility:hidden;width:0;height:0;padding-bottom:env(safe-area-inset-bottom,0px)";
  body.appendChild(inset);

  function place(focused) {
    // WebKit's innerWidth follows a pinch zoom, which is no turn of the phone.
    var zoomed = Math.abs(view.scale - 1) > 0.01;
    // A turn with the keyboard up leaves no height to read without a keyboard: the box rests, and the
    // browser scrolls it into view, until the box loses its focus.
    if (!zoomed && innerWidth !== width) {
      width = innerWidth;
      heightKnown = !focused;
      if (heightKnown) height = innerHeight;
      else body.style.removeProperty("--rest-height");
    }
    if (!zoomed && !focused && (!heightKnown || (height - view.height < KEYBOARD_AT_LEAST && height - innerHeight < KEYBOARD_AT_LEAST))) {
      if (!heightKnown || innerHeight > height) height = innerHeight;
      heightKnown = true;
      restScroll = scrollY;
      body.style.setProperty("--rest-height", height + "px");
      body.style.setProperty("--rest-inset", getComputedStyle(inset).paddingBottom);
    }
    var covered = height - view.height;
    var up = focused && heightKnown && !zoomed && !widePage.matches && covered >= KEYBOARD_AT_LEAST;
    if (!up) {
      scrolledBack = false;
      body.classList.remove("keyboard-up");
      body.style.removeProperty("--pan");
      return;
    }
    // Where the browser pans the view over the page instead (offsetTop), as Chrome may for a page that
    // doesn't scroll, the page is drawn that much lower, so it shows where it would. Right after the
    // scroll back, Safari's offsetTop may still say the scroll it undid.
    var pan = view.offsetTop;
    if (!scrolledBack && Math.round(scrollY) !== Math.round(restScroll)) {
      scrolledBack = true;
      window.scrollTo(0, restScroll);
      pan = 0;
    }
    body.style.setProperty("--pan", Math.max(0, pan) + "px");
    body.style.setProperty("--keyboard", covered + "px");
    body.classList.add("keyboard-up");
  }

  function viewChanged() { place(document.activeElement === input); }
  view.addEventListener("resize", viewChanged);
  view.addEventListener("scroll", viewChanged);
  window.addEventListener("resize", viewChanged);
  window.addEventListener("scroll", viewChanged);
  input.addEventListener("blur", function () { place(false); });
  place(false);
}
`;
