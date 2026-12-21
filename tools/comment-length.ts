export const LONGEST_COMMENT = 3;

interface Syntax {
  readonly line?: RegExp;
  readonly block?: readonly [open: string, close: string];
}

const C: Syntax = { line: /^\/\/+/u, block: ["/*", "*/"] };
const HASH: Syntax = { line: /^#+(?!!)/u };
const XML: Syntax = { block: ["<!--", "-->"] };

const SYNTAXES: Readonly<Record<string, Syntax>> = {
  css: C,
  js: C,
  jsonc: C,
  kt: C,
  kts: C,
  mjs: C,
  swift: C,
  ts: C,
  tsx: C,
  xcconfig: C,
  Fastfile: HASH,
  Gemfile: HASH,
  gitattributes: HASH,
  gitignore: HASH,
  properties: HASH,
  py: HASH,
  rb: HASH,
  sh: HASH,
  toml: HASH,
  yaml: HASH,
  yml: HASH,
  html: XML,
  plist: XML,
  svg: XML,
  xml: XML,
};

export interface LongComment {
  readonly line: number;
  readonly length: number;
}

export function longComments(path: string, text: string): LongComment[] {
  const syntax = SYNTAXES[/[^./]+$/u.exec(path)?.[0] ?? ""];
  return syntax === undefined ? [] : comments(syntax, text).filter(({ length }) => length > LONGEST_COMMENT);
}

function comments({ line: marker, block }: Syntax, text: string): LongComment[] {
  const found: { line: number; length: number }[] = [];
  let lineMarker: string | undefined;
  let inBlock = false;
  for (const [index, raw] of text.split("\n").entries()) {
    // JSX wraps a comment in braces.
    const line = raw.trim().replace(/^\{(?=\/\*)/u, "");
    const opens: boolean = !inBlock && block !== undefined && line.startsWith(block[0]);
    const marked = inBlock || opens ? undefined : marker?.exec(line)?.[0];
    if (opens || (marked !== undefined && marked !== lineMarker)) found.push({ line: index + 1, length: 0 });
    lineMarker = marked;
    const comment = found.at(-1);
    if (comment !== undefined && (inBlock || opens || marked !== undefined) && /[\p{L}\p{N}]/u.test(line))
      comment.length += 1;
    if ((inBlock || opens) && block !== undefined)
      inBlock = !line.slice(opens ? block[0].length : 0).includes(block[1]);
  }
  return found;
}
