import { CARRIED_KEY } from "./carried-record";

// In a view transition the old page is a still picture, so the record's angle and speed go over in sessionStorage.
addEventListener("pageswap", (event) => {
  const transition = event.viewTransition;
  if (!transition) return;
  if (!document.body.classList.contains("record-lands")) {
    transition.skipTransition();
    return;
  }
  const spin = document.querySelector(".deck .platter")?.getAnimations()[0];
  try {
    sessionStorage.setItem(CARRIED_KEY, JSON.stringify(spin ? { at: spin.currentTime, rpm: spin.playbackRate } : {}));
  } catch {
    transition.skipTransition();
  }
});
