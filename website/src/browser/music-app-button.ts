import type { LiveLink } from "@boppin/bop";
import type { ButtonShows } from "../rules/bop-page-rules";
import { pageSays } from "./page-says";

// Compared, not put in the selector, as any text the answer sends has to be safe here.
function buttonOf(musicApp: string): HTMLAnchorElement | undefined {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>("a.music-app")).find(
    (button) => button.dataset.musicApp === musicApp,
  );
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

export function turnReal({ id, url }: LiveLink): void {
  const button = buttonOf(id);
  if (!button) return;
  button.href = url;
  const name = button.querySelector(".name");
  if (name) {
    name.textContent = "";
    name.append(...srOnly(pageSays("open-in-before")), button.dataset.name ?? "", ...srOnly(pageSays("open-in-after")));
  }
  button.classList.remove("is-search");
}
