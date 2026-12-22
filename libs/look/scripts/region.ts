/** The rest of the file is written by hand, so only what is between the two marks changes, marks included. */
export function withRegion(file: string, start: string, end: string, written: string): string {
  const from = file.indexOf(start);
  const to = file.indexOf(end);
  if (from === -1 || to < from) throw new Error(`Nothing between "${start}" and "${end}" to write`);
  const lineStart = file.lastIndexOf("\n", from) + 1;
  const indent = file.slice(lineStart, from);
  return `${file.slice(0, lineStart)}${indent}${start}\n${written}\n${indent}${file.slice(to)}`;
}
