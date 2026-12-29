export function hasSubdomain(host: string, suffix: string): boolean {
  return host.length > suffix.length && host.endsWith(suffix) && !host.startsWith(".") && !host.includes("..");
}
