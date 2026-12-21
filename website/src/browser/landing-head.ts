import { CARRIED_KEY, type CarriedRecord } from "./carried-record";

function turning(): CarriedRecord {
  const spin = document.querySelector(".deck .platter")?.getAnimations()[0];
  return spin ? { at: spin.currentTime, rpm: spin.playbackRate } : {};
}

// In a view transition the old page is a still picture, so the record's angle and speed go over in sessionStorage.
addEventListener("pageswap", ({ viewTransition }) => {
  if (!viewTransition) return;
  if (!document.body.classList.contains("record-lands")) {
    viewTransition.skipTransition();
    return;
  }
  try {
    sessionStorage.setItem(CARRIED_KEY, JSON.stringify(turning()));
  } catch {
    viewTransition.skipTransition();
  }
});
