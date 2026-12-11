// The landing (#305's "The record"): one record from the landing page into the Bop page's sleeve, by a
// cross-document view transition both pages opt into (`viewTransition` in layout.ts). The old page
// is a still picture, so the record's angle and speed go over through sessionStorage, from the
// landing page's `pageswap` to the Bop page's `pagereveal`: the label's line doesn't jump, and the
// record slows from the wait's speed to the Bop page's. Where a browser has no such transition, or
// the Bop page takes over 4 s, no `pagereveal` has one and the Bop page's own record slides out.

const CARRIED = JSON.stringify("boppin-record");

/** Only a landed bop flies the record: anything else the landing page leaves for comes plainly. */
export const LANDING_HEAD_SCRIPT = `addEventListener("pageswap", function (event) {
  var transition = event.viewTransition;
  if (!transition) return;
  if (!document.body.classList.contains("record-lands")) return transition.skipTransition();
  var platter = document.querySelector(".deck .platter"), spin = platter && platter.getAnimations()[0];
  try {
    sessionStorage.setItem(${CARRIED}, JSON.stringify(spin ? { at: spin.currentTime, rpm: spin.playbackRate } : {}));
  } catch (error) {
    transition.skipTransition();
  }
});`;

/**
 * The Bop page never starts one, so Back and its links leave it plainly; it lands the record only
 * with what the landing page carried. `carryRecord` is `RECORD`'s in scripts.ts, whichever of the
 * two runs first.
 */
export const BOP_PAGE_HEAD_SCRIPT = `addEventListener("pageswap", function (event) {
  if (event.viewTransition) event.viewTransition.skipTransition();
});
addEventListener("pagereveal", function (event) {
  var carried = null;
  try {
    carried = JSON.parse(sessionStorage.getItem(${CARRIED}));
    sessionStorage.removeItem(${CARRIED});
  } catch (error) {}
  var transition = event.viewTransition;
  if (!transition) return;
  if (!carried) return transition.skipTransition();
  document.documentElement.classList.add("record-landed");
  window.carriedRecord = carried;
  if (window.carryRecord) window.carryRecord(carried);
});`;
