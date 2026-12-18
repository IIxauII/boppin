import { TIMES } from "../look";

const timers = new WeakMap<Element, number>();

// A screen reader doesn't read out a status region inside a button, so data-flash-in names one outside it.
function flash(button: HTMLElement, text: string): void {
  const label =
    document.getElementById(button.dataset.flashIn ?? "") ??
    button.querySelector<HTMLElement>("[data-flash]") ??
    button.querySelector<HTMLElement>(".label") ??
    button;
  label.dataset.before ??= label.textContent;
  label.textContent = text;
  label.style.animation = "none";
  void label.offsetWidth;
  label.style.removeProperty("animation");
  clearTimeout(timers.get(label));
  timers.set(
    label,
    window.setTimeout(() => {
      label.textContent = label.dataset.before ?? "";
      delete label.dataset.before;
    }, TIMES.copied),
  );
}

function copyByHand(text: string): boolean {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

async function copied(text: string): Promise<boolean> {
  // Missing outside https, whatever its type says.
  const clipboard = navigator.clipboard as Clipboard | undefined;
  if (!clipboard) return copyByHand(text);
  return clipboard.writeText(text).then(
    () => true,
    () => false,
  );
}

export function copyOnClick(): void {
  document.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("[data-copy]");
    if (!button) return;
    void copied(button.dataset.copy ?? "").then((done) => {
      flash(button, (done ? button.dataset.copied : button.dataset.copyFailed) ?? "");
    });
  });
}

export function shareOnClick(): void {
  if (!("share" in navigator)) return;
  for (const button of document.querySelectorAll<HTMLElement>("[data-share]")) {
    button.hidden = false;
    button.addEventListener("click", () => {
      const { title = "", share: url = "" } = button.dataset;
      navigator.share({ title, url }).catch(() => {});
    });
  }
}
