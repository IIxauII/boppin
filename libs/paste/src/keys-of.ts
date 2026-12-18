/** `table`'s own keys, in its order, where `Object.keys` types them as any text. */
export function keysOf<Key extends string>(table: Readonly<Record<Key, unknown>>): Key[] {
  const isKey = (key: string): key is Key => Object.hasOwn(table, key);
  return Object.keys(table).filter((key) => isKey(key));
}
