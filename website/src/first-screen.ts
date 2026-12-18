/** By the pointer, not by width alone: a touch screen of any width gets the phone's pick (#293). */
export const WIDE_PAGE = "(min-width:880px) and (hover:hover) and (pointer:fine)";
export const PHONES_PICK = `not all and ${WIDE_PAGE}`;

/** Goes after the Paste box's script, which defines `widePage` and runs the setup hook. */
export const KEYBOARD_RIDE_SCRIPT = `pasteBoxHooks.setup.push(function (form) {
  if (!form) return;
  if (widePage.matches) form.elements.url.focus();
  if (window.visualViewport) rideTheKeyboard(form, window.visualViewport);
});

// A keyboard covers more px than this; a browser's toolbars coming and going cover less.
var KEYBOARD_AT_LEAST = 120;

// Safari ignores interactive-widget, so the page moves the box itself, as measured on an iPhone in Safari 26.4 (#255).
function rideTheKeyboard(form, view) {
  var body = document.body, input = form.elements.url;
  var width = innerWidth, height = innerHeight, heightKnown = true, restScroll = scrollY, scrolledBack = false;
  var inset = document.createElement("div");
  inset.style.cssText = "position:fixed;visibility:hidden;width:0;height:0;padding-bottom:env(safe-area-inset-bottom,0px)";
  body.appendChild(inset);

  function place(focused) {
    // WebKit's innerWidth follows a pinch zoom, which is no turn of the phone.
    var zoomed = Math.abs(view.scale - 1) > 0.01;
    // A turn with the keyboard up leaves no height to read without a keyboard, so the box rests until it loses focus.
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
      // Read at rest, as safe-area-inset-bottom grows while the keyboard is up.
      body.style.setProperty("--rest-inset", getComputedStyle(inset).paddingBottom);
    }
    // Not from innerHeight, which follows the page's scroll while the keyboard is up.
    var covered = height - view.height;
    var up = focused && heightKnown && !zoomed && !widePage.matches && covered >= KEYBOARD_AT_LEAST;
    if (!up) {
      scrolledBack = false;
      body.classList.remove("keyboard-up");
      body.style.removeProperty("--pan");
      return;
    }
    // Chrome may pan the view over a page that doesn't scroll, so the page is drawn that much lower.
    var pan = view.offsetTop;
    // Safari scrolls the page to centre a focused box, and right after the scroll back its offsetTop may still say the
    // scroll it undid.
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
  // Not on pointerdown: a box that moved then lost the tap, and Safari reports the keyboard's full height as it starts
  // to rise.
  view.addEventListener("resize", viewChanged);
  view.addEventListener("scroll", viewChanged);
  window.addEventListener("resize", viewChanged);
  window.addEventListener("scroll", viewChanged);
  input.addEventListener("blur", function () { place(false); });
  place(false);
}
`;
