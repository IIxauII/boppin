/** For a file that is partly written by hand, or by more than one script. */
export function withRegion(file: string, start: string, end: string, written: string): string {
  const from = file.indexOf(start);
  const to = file.indexOf(end);
  if (from === -1 || to < from) throw new Error(`Nothing between "${start}" and "${end}" to write`);
  const lineStart = file.lastIndexOf("\n", from) + 1;
  const indent = file.slice(lineStart, from);
  return `${file.slice(0, lineStart)}${indent}${start}\n${written}\n${indent}${file.slice(to)}`;
}
