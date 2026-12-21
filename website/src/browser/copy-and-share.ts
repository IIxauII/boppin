import { TIMES } from "../rules/look";
import { closest } from "./closest";

const flashes = new WeakMap<HTMLElement, number>();

// A screen reader doesn't read out a status region inside a button, so data-flash-in names one outside it.
function labelOf(button: HTMLElement): HTMLElement {
  return (
    document.querySelector<HTMLElement>(`[id="${button.dataset.flashIn ?? ""}"]`) ??
    button.querySelector<HTMLElement>("[data-flash]") ??
    button.querySelector<HTMLElement>(".label") ??
    button
  );
}

function flash(button: HTMLElement, text: string): void {
  const label = labelOf(button);
  label.dataset.before ??= label.textContent;
  label.textContent = text;
  label.style.animation = "none";
  label.getBoundingClientRect();
  label.style.removeProperty("animation");
  clearTimeout(flashes.get(label));
  flashes.set(
    label,
    setTimeout(() => {
      label.textContent = label.dataset.before ?? "";
      delete label.dataset.before;
    }, TIMES.copied),
  );
}

function copyBySelecting(text: string): boolean {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();
  try {
    // oxlint-disable-next-line typescript/no-deprecated -- the only way to copy without navigator.clipboard
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

// Not in an old browser, nor on a page not served over https.
function newClipboard(): Clipboard | undefined {
  return navigator.clipboard;
}

async function copies(text: string): Promise<boolean> {
  const clipboard = newClipboard();
  if (!clipboard || !("writeText" in clipboard)) return copyBySelecting(text);
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

async function copy(button: HTMLElement): Promise<void> {
  const { copy: text = "", copied = "", copyFailed = "" } = button.dataset;
  flash(button, (await copies(text)) ? copied : copyFailed);
}

async function share(button: HTMLElement): Promise<void> {
  try {
    const { title = "", share: url = "" } = button.dataset;
    await navigator.share({ title, url });
  } catch {}
}

function show(selector: string): void {
  for (const hidden of document.querySelectorAll<HTMLElement>(selector)) hidden.hidden = false;
}

export function startCopyAndShare(): void {
  document.addEventListener("click", (event) => {
    const shares = closest(event, "[data-share]");
    const copied = closest(event, "[data-copy]");
    if (shares) void share(shares);
    else if (copied) void copy(copied);
  });
  show(".pass-on");
  if ("share" in navigator) show("[data-share]");
}
