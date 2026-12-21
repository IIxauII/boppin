/** Returns the function that puts a cover on the record's label, or with `null` its own label back. */
export function recordLabel(): (cover: string | null) => void {
  const ownLabel = document.querySelector(".deck .disc-label");
  return (cover) => {
    const label = document.querySelector(".deck .disc-label");
    if (!label || !ownLabel) return;
    const shown = label === ownLabel ? null : label.getAttribute("src");
    if (shown === cover) return;
    if (cover === null) {
      label.replaceWith(ownLabel);
      return;
    }
    const image = document.createElement("img");
    image.className = "disc-label";
    image.alt = "";
    image.referrerPolicy = "no-referrer";
    image.src = cover;
    label.replaceWith(image);
  };
}
