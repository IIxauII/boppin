import { CARRIED_KEY, type CarriedRecord } from "./carried-record";

addEventListener("pageswap", (event) => {
  event.viewTransition?.skipTransition();
});

// `pagereveal` has no transition where the browser can't do one or the page takes over 4 s.
addEventListener("pagereveal", (event) => {
  let carried: CarriedRecord | null = null;
  try {
    carried = JSON.parse(sessionStorage.getItem(CARRIED_KEY) ?? "null") as CarriedRecord | null;
    sessionStorage.removeItem(CARRIED_KEY);
  } catch {}
  const transition = event.viewTransition;
  if (!transition) return;
  if (!carried) {
    transition.skipTransition();
    return;
  }
  document.documentElement.classList.add("record-landed");
  window.carriedRecord = carried;
  window.carryRecord?.(carried);
});
