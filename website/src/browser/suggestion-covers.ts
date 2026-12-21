import { COVER_RULES, type Cover } from "../rules/cover-rules";
import { retryCover } from "./cover-retry";
import { drawnCover } from "./suggestion-rows";

const tries = new WeakMap<HTMLImageElement, Cover>();

function coverOf({ target }: Event): HTMLImageElement | null {
  return target instanceof HTMLImageElement && target.matches(".song-cover") ? target : null;
}

function coverFailed(cover: HTMLImageElement): void {
  const tried = COVER_RULES.failed(tries.get(cover) ?? COVER_RULES.start("Suggestion", true), performance.now());
  tries.set(cover, tried);
  const drawn = tried.shows === "the drawn record";
  if (drawn && tried.nextTryAt === null) {
    cover.replaceWith(...drawnCover());
    return;
  }
  cover.classList.toggle("drawn", drawn);
  retryCover(tried, (again) => {
    tries.set(cover, again);
    cover.src = cover.getAttribute("src") ?? "";
  });
}

// Both listen on the way down, as an image's load and error don't bubble.
export function retrySuggestionCovers(panel: HTMLElement): void {
  panel.addEventListener(
    "error",
    (event) => {
      const cover = coverOf(event);
      if (cover) coverFailed(cover);
    },
    true,
  );
  panel.addEventListener("load", (event) => coverOf(event)?.classList.remove("drawn"), true);
}
