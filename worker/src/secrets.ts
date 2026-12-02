/**
 * The one way a finder, a source music app or an ISRC source says it needs a key: the names of the Worker
 * secrets it reads. Its list goes through `switchedOn`, so an entry whose secrets aren't all set is
 * not in the list at all, and nothing asks it or waits for it.
 */
export interface NeedsSecrets {
  secrets: readonly string[];
  /** Worker secrets that turn a part of the entry on: handed to it when set, never switching it off. */
  switches?: readonly string[];
}

export type SecretValues = Readonly<Record<string, string>>;

/** `env` is the Worker's `env`: secrets sit in it beside the bindings, as text. */
export function switchedOn<T extends NeedsSecrets>(env: object, all: readonly T[]): T[] {
  return all.filter((entry) => entry.secrets.every((name) => secret(env, name) !== null));
}

export function secretsFor(env: object, entry: NeedsSecrets): SecretValues {
  const values: Record<string, string> = {};
  for (const name of [...entry.secrets, ...(entry.switches ?? [])]) {
    const value = secret(env, name);
    if (value !== null) values[name] = value;
  }
  return values;
}

function secret(env: object, name: string): string | null {
  const value = (env as Record<string, unknown>)[name];
  return typeof value === "string" && value.length > 0 ? value : null;
}
