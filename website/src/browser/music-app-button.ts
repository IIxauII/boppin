import type { ButtonShows } from "../rules/bop-page-rules";
import { pageSays } from "./page-says";

export interface SentLink {
  readonly musicApp: string;
  readonly url: string;
}

function buttonOf(musicApp: string): HTMLAnchorElement | null {
  return document.querySelector<HTMLAnchorElement>(`a.music-app[data-music-app="${musicApp}"]`);
}

export function shows(musicApp: string): ButtonShows {
  const button = buttonOf(musicApp);
  if (!button) return "no button";
  return button.classList.contains("is-search") ? "search link" : "real link";
}

function srOnly(text: string): HTMLElement[] {
  if (text === "") return [];
  const span = document.createElement("span");
  span.className = "sr-only";
  span.textContent = text;
  return [span];
}

export function turnReal({ musicApp, url }: SentLink): void {
  const button = buttonOf(musicApp);
  if (!button) return;
  button.href = url;
  button
    .querySelector(".name")
    ?.replaceChildren(
      ...srOnly(pageSays("open-in-before")),
      button.dataset.name ?? "",
      ...srOnly(pageSays("open-in-after")),
    );
  button.classList.remove("is-search");
}
