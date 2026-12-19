/** Runs in the page, so it holds all it needs. */
export function elementLines(): string[] {
  const SVG = "http://www.w3.org/2000/svg";
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- the page gets this function alone.
  const gapCounts = ({ parentElement }: ChildNode, sibling: ChildNode | null) => {
    const beside = sibling ?? parentElement;
    // A template's own edge has no parent and nothing in it has a display, so there every gap counts.
    if (!(beside instanceof Element)) return beside === null;
    if (beside.localName === "br") return false;
    const { display } = getComputedStyle(beside);
    return display === "inline" || display === "" || (sibling !== null && display.startsWith("inline"));
  };

  // A gap beside an inline element shows, so it is kept, and any other is how the markup is laid out.
  const textLines = (text: ChildNode): string[] => {
    const parent = text.parentElement;
    const data = text.nodeValue ?? "";
    if (parent?.localName === "style") return data.split(/(?<=[;{}])/u).map((rule) => rule.trim());
    const words = data.replaceAll(/[ \t\r\n\f]+/gu, " ");
    const drawn = parent?.namespaceURI === SVG;
    const before = !drawn && words.startsWith(" ") && gapCounts(text, text.previousSibling);
    const after = !drawn && words.endsWith(" ") && gapCounts(text, text.nextSibling);
    const trimmed = words.replaceAll(/^ | $/gu, "");
    if (trimmed === "") return before && after ? ['" "'] : [];
    return [`"${before ? " " : ""}${trimmed}${after ? " " : ""}"`];
  };

  const lines = (node: ChildNode): string[] => {
    if (node.nodeType === Node.TEXT_NODE) return textLines(node);
    if (!(node instanceof Element)) return [];
    const name = `${node.namespaceURI === SVG ? "svg:" : ""}${node.localName}`;
    const nonce = node instanceof HTMLElement ? node.nonce : undefined;
    const attributes = [...node.attributes]
      .map(({ name: key, value }: { readonly name: string; readonly value: string }) => {
        if (key === "class") return `class="${[...node.classList].join(" ")}"`;
        // Chromium empties the attribute once a policy applies, and keeps the nonce in the property.
        return `${key}="${key === "nonce" ? (nonce ?? value) : value}"`;
      })
      .toSorted();
    const inside = node instanceof HTMLTemplateElement ? node.content.childNodes : node.childNodes;
    const children = [...inside].flatMap((child) => lines(child));
    return [
      `<${name}>`,
      ...attributes.map((one) => `<${name} ${one}>`),
      ...children,
      ...(children.length === 0 ? [] : [`</${name}>`]),
    ];
  };

  return [`<!doctype ${document.doctype?.name}>`, ...lines(document.documentElement)];
}
