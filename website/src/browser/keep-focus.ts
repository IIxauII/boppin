// Keeps the focus, and a phone's keyboard, in the field when `pressed` is pressed.
export function keepFocus(pressed: Element): void {
  pressed.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
}
