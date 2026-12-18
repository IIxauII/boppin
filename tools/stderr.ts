/** What a failed command wrote to stderr, as `execFile` and `execFileSync` put it on their error; "" for none. */
export function stderrOf(error: unknown): string {
  return error instanceof Error && "stderr" in error && typeof error.stderr === "string" ? error.stderr : "";
}
