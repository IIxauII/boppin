import { COVER_RULES } from "../cover-rules";
import { tryCoverAgain } from "./cover-retry";

export function retrySleeveCover(): void {
  const cover = document.querySelector<HTMLImageElement>("#sleeve .art img");
  if (!cover) return;
  const address = cover.getAttribute("src") ?? "";
  const label = document.querySelector<HTMLImageElement>("#sleeve img.disc-label");
  let tried = COVER_RULES.start("sleeve", true);
  const draw = () => cover.classList.toggle("not-there", tried.shows !== "the cover");
  const loaded = () => {
    tried = COVER_RULES.loaded(tried);
    draw();
  };
  const failed = () => {
    tried = COVER_RULES.failed(tried, performance.now());
    draw();
    tryCoverAgain(tried, (again) => {
      tried = again;
      cover.src = address;
      if (label) label.src = address;
    });
  };
  cover.addEventListener("load", loaded);
  cover.addEventListener("error", failed);
  if (!cover.complete) draw();
  else if (cover.naturalWidth > 0) loaded();
  else failed();
}
