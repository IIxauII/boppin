import { ASKED_PATH } from "../rules/endpoints";
import { SAVE_OFFER_RULES } from "../rules/save-offer-rules";
import { closest } from "./closest";

export function startSaveOffer(): void {
  const offer = document.querySelector<HTMLElement>(".save-offer");
  const name = document.querySelector("[data-save-offer-name]");
  const yes = document.querySelector<HTMLAnchorElement>("[data-save-offer-yes]");
  if (offer && name && yes) offerOnClick(offer, name, yes);
}

function offerOnClick(offer: HTMLElement, name: Element, yes: HTMLAnchorElement): void {
  let offering = SAVE_OFFER_RULES.start();
  const asking = new AbortController();

  function opened({ dataset }: HTMLElement): void {
    const step = SAVE_OFFER_RULES.opened(offering, dataset.musicApp ?? "");
    offering = step.offer;
    if (!step.writesAsked) return;
    name.textContent = dataset.name ?? "";
    yes.href = dataset.save ?? "";
    offer.hidden = false;
    fetch(ASKED_PATH, { keepalive: true, signal: asking.signal }).catch(() => {});
  }

  document.addEventListener("click", (event) => {
    const musicApp = closest(event, "a.music-app");
    if (musicApp) {
      opened(musicApp);
      return;
    }
    // Yes writes the same cookie: an answer still on its way would put "asked" over the music app just saved.
    if (closest(event, "[data-save-offer-yes]")) asking.abort();
    if (!closest(event, "[data-save-offer-no]")) return;
    offering = SAVE_OFFER_RULES.notNow(offering);
    offer.hidden = true;
  });
}
