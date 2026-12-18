// In a view transition the old page is a still picture, so the record's angle and speed go over in sessionStorage.
const CARRIED = JSON.stringify("boppin-record");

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

/** `pagereveal` has no transition where the browser can't do one or the page takes over 4 s. */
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
