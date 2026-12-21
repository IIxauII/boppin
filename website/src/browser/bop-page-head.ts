import { CARRIED_KEY, type CarriedRecord } from "./carried-record";

function takeCarried(): CarriedRecord | null {
  try {
    const carried: unknown = JSON.parse(sessionStorage.getItem(CARRIED_KEY) ?? "null");
    sessionStorage.removeItem(CARRIED_KEY);
    return typeof carried === "object" ? carried : null;
  } catch {
    return null;
  }
}

addEventListener("pageswap", ({ viewTransition }) => {
  viewTransition?.skipTransition();
});

window.carriedRecord = new Promise((resolve) => {
  // `pagereveal` has no transition where the browser can't do one or the page takes over 4 s.
  addEventListener("pagereveal", ({ viewTransition }) => {
    const carried = takeCarried();
    if (!viewTransition) return;
    if (!carried) {
      viewTransition.skipTransition();
      return;
    }
    document.documentElement.classList.add("record-landed");
    resolve(carried);
  });
});
