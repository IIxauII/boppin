export type LogEntry = Readonly<Record<string, unknown>>;
export type Log = (entry: LogEntry) => void;

/** Workers Logs indexes the JSON fields. */
export function log(entry: LogEntry): void {
  console.log(JSON.stringify(entry));
}

export function logError(entry: LogEntry): void {
  console.error(JSON.stringify(entry));
}

export function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
