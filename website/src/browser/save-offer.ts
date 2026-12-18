import { SAVE_OFFER_RULES } from "../save-offer-rules";
import { ASKED_PATH } from "../saved-music-app";

export function offerToSave(offer: HTMLElement): void {
  let offering = SAVE_OFFER_RULES.start();
  let asking: AbortController | null = null;
  const yes = offer.querySelector<HTMLAnchorElement>("[data-save-offer-yes]");

  document.addEventListener("click", (event) => {
    const musicApp = (event.target as Element).closest<HTMLElement>("a.music-app");
    if (!musicApp) return;
    const step = SAVE_OFFER_RULES.opened(offering, musicApp.dataset.musicApp ?? "");
    offering = step.offer;
    if (offering.offers === null) return;
    offer.querySelector("[data-save-offer-name]")?.replaceChildren(musicApp.dataset.name ?? "");
    if (yes) yes.href = musicApp.dataset.save ?? "/";
    offer.hidden = false;
    if (!step.writesAsked) return;
    asking = new AbortController();
    fetch(ASKED_PATH, { keepalive: true, signal: asking.signal }).catch(() => {});
  });
  // Yes writes the same cookie: an answer still on its way would put "asked" over the music app just saved.
  yes?.addEventListener("click", () => asking?.abort());
  offer.querySelector("[data-save-offer-no]")?.addEventListener("click", () => {
    offering = SAVE_OFFER_RULES.notNow(offering);
    offer.hidden = true;
  });
}
