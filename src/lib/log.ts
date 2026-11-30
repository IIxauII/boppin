/** Workers Logs indexes the JSON fields. */
export function log(entry: Record<string, unknown>): void {
  console.log(JSON.stringify(entry));
}

export function logError(entry: Record<string, unknown>): void {
  console.error(JSON.stringify(entry));
}

export function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
