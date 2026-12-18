/**
 * `pattern` with each letter in upper or lower case, for a pattern with `u` in place of `i`: beside `u`, `i` also
 * takes ſ for an s and the Kelvin sign for a k, in `\b` and `\w` too. A class (`[a-z]`) stays as it is, so it names
 * both cases itself. It knows no letter that belongs to a longer escape or a group's name (`\p{L}`, `(?<name>)`): such
 * a pattern throws.
 */
export function anyCase(pattern: RegExp): RegExp {
  const source = pattern.source.replaceAll(/\\.|\[(?:\\.|[^\]\\])*\]|[A-Za-z]/gu, (part) =>
    part.length === 1 ? `[${part.toLowerCase()}${part.toUpperCase()}]` : part,
  );
  return new RegExp(source, pattern.flags);
}
