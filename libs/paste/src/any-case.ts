/**
 * Beside `u`, the `i` flag also takes ſ for an s and the Kelvin sign for a k, so both cases are written out here,
 * except in a class (`[a-z]`), which has to name both itself.
 */
export function anyCase(pattern: RegExp): RegExp {
  if (pattern.ignoreCase) throw new Error("anyCase pattern must not set the i flag");
  // Not `replaceAll`: this runs in boppin.de's pages too, and Safari has that only from 13.1.
  const parts = pattern.source.split(/(\\.|\[(?:\\.|[^\]\\])*\]|[A-Za-z])/u);
  const source = parts.map((part) =>
    /^[A-Za-z]$/u.test(part) ? `[${part.toLowerCase()}${part.toUpperCase()}]` : part,
  );
  return new RegExp(source.join(""), pattern.flags);
}
