import { field, text } from "./lib/json";

export interface NeedsSecrets {
  readonly secrets: readonly string[];
  readonly switches?: readonly string[];
}

export type SecretValues = Readonly<Record<string, string>>;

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
  return text(field(env, name));
}
