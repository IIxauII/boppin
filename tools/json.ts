// The Worker's src/lib/json.ts reads the same way. It isn't shared: several scripts run with no packages installed.

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null;

/** What `value` holds under `key`, or undefined when it is no object or has no such key. */
export function field(value: unknown, key: string): unknown {
  return isObject(value) ? value[key] : undefined;
}

/** `value` when it is a list, or an empty one. */
export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
