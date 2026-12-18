/** Not `record[key]` alone: a key such as "constructor" would find Object.prototype's. */
export function own<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

/** For a key `read` let through, or one of this script's own: where it is missing, this script is wrong, not a text. */
export function known<T>(record: Readonly<Record<string, T>>, key: string): T {
  const value = own(record, key);
  if (value === undefined) throw new Error(`${key} is none of ${Object.keys(record).join(", ")}`);
  return value;
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
