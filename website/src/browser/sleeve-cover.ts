import { COVER_RULES } from "../rules/cover-rules";
import { retryCover } from "./cover-retry";

export function startSleeveCover(): void {
  const cover = document.querySelector<HTMLImageElement>("#sleeve .art img");
  if (cover) tryCover(cover);
}

function tryCover(cover: HTMLImageElement): void {
  const address = cover.getAttribute("src") ?? "";
  const label = document.querySelector<HTMLImageElement>("#sleeve img.disc-label");
  let tried = COVER_RULES.start("sleeve", true);

  function draw(): void {
    cover.classList.toggle("not-there", tried.shows !== "the cover");
  }
  function loaded(): void {
    tried = COVER_RULES.loaded(tried);
    draw();
  }
  // A cover that failed before this script ran is complete, and its error event can still come.
  function failed(): void {
    if (tried.nextTryAt !== null) return;
    tried = COVER_RULES.failed(tried, performance.now());
    draw();
    retryCover(tried, (again) => {
      tried = again;
      cover.src = address;
      if (label) label.src = address;
    });
  }

  cover.addEventListener("load", loaded);
  cover.addEventListener("error", failed);
  if (!cover.complete) draw();
  else if (cover.naturalWidth > 0) loaded();
  else failed();
}
