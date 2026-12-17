import { RECORD as LOOK, TIMES } from "./look";
import { turntableScript } from "./turntable";

// Every page must work without these scripts, but for the song search: the Suggestions need the
// landing script, and without it the paste box takes links only.

const COPY = `
// A second flash while one shows restarts the wait and any entry animation, and still puts the
// original text back. data-flash-in names a status region outside the button, which a screen
// reader reads out where one inside a button is not.
function flash(button, text) {
  var label = document.getElementById(button.getAttribute("data-flash-in")) || button.querySelector("[data-flash]") || button.querySelector(".label") || button;
  if (!label.hasAttribute("data-before")) label.setAttribute("data-before", label.textContent);
  label.textContent = text;
  label.style.animation = "none";
  void label.offsetWidth;
  label.style.removeProperty("animation");
  clearTimeout(label.flashTimer);
  label.flashTimer = setTimeout(function () {
    label.textContent = label.getAttribute("data-before");
    label.removeAttribute("data-before");
  }, ${TIMES.copied});
}
function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
  return new Promise(function (resolve, reject) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy") ? resolve() : reject(); } catch (error) { reject(error); }
    area.remove();
  });
}
// Share shows only where the browser has a share sheet.
function showShare() {
  if (!navigator.share) return;
  document.querySelectorAll("[data-share]").forEach(function (button) { button.hidden = false; });
}
document.addEventListener("click", function (event) {
  var share = event.target.closest("[data-share]");
  if (share) {
    navigator.share({ title: share.getAttribute("data-title"), url: share.getAttribute("data-share") }).catch(function () {});
    return;
  }
  // On the bop page the sleeve also copies the link.
  var record = event.target.closest("[data-spin]");
  if (record) record.classList.toggle("spinning");
  var button = event.target.closest("[data-copy]");
  if (!button) return;
  // The button carries its texts in the page's language, so this script holds none.
  copyText(button.getAttribute("data-copy")).then(
    function () { flash(button, button.getAttribute("data-copied")); },
    function () { flash(button, button.getAttribute("data-copy-failed")); }
  );
});
`;

// The turning is one Web Animation of one turn a minute, so its playbackRate is the speed in rpm,
// and the browser keeps the angle when the rate changes: no jumps, and a steady spin runs with no
// script at all. The loop below runs only while the speed or the lean is still changing.
const RECORD = `
var turnRecords = function () {};
(function () {
  if (!Element.prototype.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  ${turntableScript("turntable")}
  var LEAN = 6, NUDGE = 3, NUDGE_MAX = 14;
  var kicks = [], carries = [], waiting = false;
  // turnRecords(true) turns every record at the wait's speed until turnRecords(false): the landing
  // page's paste box turns them so while a paste waits.
  turnRecords = function (fast) { waiting = fast; kicks.forEach(function (kick) { kick(); }); };

  // Never more than 1200 pixels across, so a big record on a sharp screen doesn't hold a huge bitmap
  // for a few hundred specks. The same seed every time, so the dust never moves between visits.
  function drawDust(canvas) {
    var size = canvas.parentNode.offsetWidth;
    if (!size) return;
    canvas.drawnFor = size;
    var ratio = Math.min(2, window.devicePixelRatio || 1, 1200 / size);
    canvas.width = canvas.height = Math.round(size * ratio);
    var c = canvas.getContext("2d");
    if (!c) return;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    var seed = ${LOOK.dustSeed};
    var rand = function () {
      seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    var r = size / 2, inner = r * ${LOOK.dustInner}, outer = r * ${LOOK.dustOuter};
    c.fillStyle = c.strokeStyle = getComputedStyle(canvas).getPropertyValue("--dust").trim();
    var radius = inner + (${LOOK.scratchPlace} + rand() * ${LOOK.scratchPlaceRange}) * (outer - inner), start = rand() * Math.PI * 2;
    c.globalAlpha = ${LOOK.scratchOpacity}; c.lineWidth = ${LOOK.scratchWidth};
    c.beginPath(); c.arc(r, r, radius, start, start + ${LOOK.scratchLength} + rand() * ${LOOK.scratchLengthRange}); c.stroke();
    var specks = Math.round(Math.PI * (outer * outer - inner * inner) / ${LOOK.dustArea});
    for (var i = 0; i < specks; i++) {
      var d = Math.sqrt(inner * inner + rand() * (outer * outer - inner * inner)), a = rand() * Math.PI * 2;
      c.globalAlpha = ${LOOK.speckOpacity} + rand() * ${LOOK.speckOpacityRange};
      c.beginPath(); c.arc(r + d * Math.cos(a), r + d * Math.sin(a), ${LOOK.speckRadius} + Math.pow(rand(), ${LOOK.speckRadiusPower}) * ${LOOK.speckRadiusRange}, 0, Math.PI * 2); c.fill();
    }
  }

  function ease(dt, tau) { return 1 - Math.exp(-dt / tau); }

  document.querySelectorAll("[data-spin]").forEach(function (holder) {
    var disc = holder.classList.contains("disc") ? holder : holder.querySelector(".disc");
    var platter = disc && disc.querySelector(".platter");
    if (!platter) return;
    var canvas = document.createElement("canvas");
    canvas.className = "dust";
    platter.prepend(canvas);
    drawDust(canvas);
    // Drawn again once a change of size is over, not on every frame of the record's rise.
    var redraw = 0;
    if (window.ResizeObserver) new ResizeObserver(function () {
      clearTimeout(redraw);
      if (platter.offsetWidth !== canvas.drawnFor) redraw = setTimeout(function () { drawDust(canvas); }, 150);
    }).observe(platter);

    platter.classList.add("live");
    var spin = platter.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: 60000, iterations: Infinity });
    var hover = false, speed = target(), push = 0, raf = 0, last = 0;
    var leanX = 0, leanY = 0, toX = 0, toY = 0, lastAngle = null;
    spin.playbackRate = speed;

    function target() {
      return turntable.turnsPerMinute({ waiting: waiting, tapped: holder.classList.contains("spinning"), hovered: hover });
    }
    function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } }
    function step(now) {
      var dt = Math.min(${LOOK.speedStepMost / 1000}, (now - last) / 1000), goal = target();
      last = now;
      speed += (goal - speed) * ease(dt, goal > speed ? ${LOOK.speedUp / 1000} : ${LOOK.speedDown / 1000});
      push -= push * ease(dt, 1.4);
      leanX += (toX - leanX) * ease(dt, 0.22);
      leanY += (toY - leanY) * ease(dt, 0.22);
      var settled = Math.abs(goal - speed) < 0.02 && Math.abs(push) < 0.02 && Math.abs(toX - leanX) + Math.abs(toY - leanY) < 0.01;
      if (settled) { speed = goal; push = 0; leanX = toX; leanY = toY; }
      spin.playbackRate = speed + push;
      if (leanX || leanY) {
        holder.style.setProperty("--lean-x", leanX.toFixed(2) + "deg");
        holder.style.setProperty("--lean-y", leanY.toFixed(2) + "deg");
      } else {
        holder.style.removeProperty("--lean-x");
        holder.style.removeProperty("--lean-y");
      }
      raf = settled ? 0 : requestAnimationFrame(step);
    }

    holder.addEventListener("pointerenter", function (event) {
      if (event.pointerType !== "mouse") return;
      hover = true; lastAngle = null; kick();
    });
    holder.addEventListener("pointerleave", function () {
      hover = false; toX = toY = 0; lastAngle = null; kick();
    });
    holder.addEventListener("pointermove", function (event) {
      if (!hover) return;
      // The pointer can be past the sleeve's edge, over the slid-out record: lean no further than LEAN.
      var box = holder.getBoundingClientRect(), round = platter.getBoundingClientRect();
      var clamp = function (n) { return Math.max(-1, Math.min(1, n)); };
      toX = -clamp((event.clientY - box.top) / box.height * 2 - 1) * LEAN;
      toY = clamp((event.clientX - box.left) / box.width * 2 - 1) * LEAN;
      // The platter's box grows as it turns, but its centre stays put; its width doesn't change.
      var dx = event.clientX - (round.left + round.width / 2), dy = event.clientY - (round.top + round.height / 2);
      var angle = Math.atan2(dy, dx) * 180 / Math.PI, width = platter.offsetWidth;
      // A hard sweep against the spin can briefly turn it backwards; moving near the middle doesn't nudge.
      if (lastAngle !== null && dx * dx + dy * dy > width * width * 0.04) {
        var turned = angle - lastAngle;
        if (turned > 180) turned -= 360; else if (turned < -180) turned += 360;
        push = Math.max(-NUDGE_MAX, Math.min(NUDGE_MAX, push + turned / 90 * NUDGE));
      }
      lastAngle = angle;
      kick();
    });
    // The click also toggles "spinning" (in the click handler above); look at it on the next frame.
    holder.addEventListener("click", kick);
    kicks.push(kick);
    carries.push(function (carried) {
      if (typeof carried.at === "number") spin.currentTime = carried.at;
      if (typeof carried.rpm === "number") { speed = carried.rpm; spin.playbackRate = speed; kick(); }
    });
  });

  // The Bop page's record takes over the landing page's angle and speed when it lands (record-landing.ts).
  window.carryRecord = function (carried) { carries.forEach(function (carry) { carry(carried); }); };
  if (window.carriedRecord) window.carryRecord(window.carriedRecord);
})();
`;

/** `own` shares the function with Copy, Share and the record, so it may call theirs and return early. Our own code only: it is inlined unescaped. */
export function pageScript(own: string): string {
  return `(function () {\n${COPY}\n${RECORD}\n${own}\n})();`;
}
