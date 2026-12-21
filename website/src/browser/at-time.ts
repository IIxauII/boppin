export function atTime(due: number, run: () => void): number {
  return setTimeout(run, Math.max(0, due - performance.now()));
}
