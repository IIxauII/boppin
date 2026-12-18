// Not shared with the Worker's src/lib/json.ts: several scripts run with no packages installed.

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null;

export function field(value: unknown, key: string): unknown {
  return isObject(value) ? value[key] : undefined;
}
