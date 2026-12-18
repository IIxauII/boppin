/**
 * Beside `u`, the `i` flag also takes ſ for an s and the Kelvin sign for a k, so both cases are written out here,
 * except in a class (`[a-z]`), which has to name both itself.
 */
export function anyCase(pattern: RegExp): RegExp {
  const source = pattern.source.replaceAll(/\\.|\[(?:\\.|[^\]\\])*\]|[A-Za-z]/gu, (part) =>
    part.length === 1 ? `[${part.toLowerCase()}${part.toUpperCase()}]` : part,
  );
  return new RegExp(source, pattern.flags);
}
