import { readerFrom, type Reader } from "@boppin/website";
import { describe, logError } from "../lib/log";

const IPV6_HEXTET = /^[0-9a-f]{1,4}$/u;
const IPV4_OCTET = /^\d{1,3}$/u;

export function readerOf(request: Request): Reader {
  return readerFrom((name) => request.headers.get(name), request.cf?.country);
}

export function visitorOf(request: Request): string | null {
  const ip = request.headers.get("CF-Connecting-IP");
  return ip === null ? null : normalizeVisitor(ip);
}

export function isCrossSite(request: Request): boolean {
  return request.headers.get("Sec-Fetch-Site")?.trim().toLowerCase() === "cross-site";
}

export function methodNotAllowed(allow: string): Response {
  return new Response("Method not allowed", {
    status: 405,
    headers: {
      Allow: allow,
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function logUnhandled({ pathname }: URL, error: unknown): void {
  logError({ event: "unhandled", path: pathname, error: describe(error) });
}

function ipv4Hextets(text: string): readonly [string, string] | null {
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!IPV4_OCTET.test(part)) return null;
    const value = Number(part);
    if (value > 255) return null;
    octets.push(value);
  }
  const [a = 0, b = 0, c = 0, d = 0] = octets;
  return [(a * 256 + b).toString(16), (c * 256 + d).toString(16)];
}

function expandIpv6(address: string): readonly string[] | null {
  const lastColon = address.lastIndexOf(":");
  const tail = address.slice(lastColon + 1);
  let body = address;
  if (tail.includes(".")) {
    const pair = ipv4Hextets(tail);
    if (pair === null) return null;
    body = `${address.slice(0, lastColon + 1)}${pair[0]}:${pair[1]}`;
  }
  const halves = body.split("::");
  if (halves.length > 2) return null;
  let groups: string[];
  if (halves.length === 2) {
    const [leftRaw = "", rightRaw = ""] = halves;
    const left = leftRaw === "" ? [] : leftRaw.split(":");
    const right = rightRaw === "" ? [] : rightRaw.split(":");
    const missing = 8 - left.length - right.length;
    if (missing < 1) return null;
    groups = [...left, ...Array.from({ length: missing }, () => "0"), ...right];
  } else {
    groups = body.split(":");
    if (groups.length !== 8) return null;
  }
  if (!groups.every((group) => IPV6_HEXTET.test(group))) return null;
  return groups.map((group) => group.padStart(4, "0"));
}

const hexByte = (hex: string): number => Number.parseInt(hex, 16);

/** IPv6 visitors get a /64 key so rotating host addresses can't sidestep limits; IPv4-mapped ones keep their IPv4. */
function normalizeVisitor(ip: string): string {
  const trimmed = ip.trim();
  if (!trimmed.includes(":")) return trimmed;
  const withoutZone = trimmed.split("%", 1)[0] ?? trimmed;
  const hextets = expandIpv6(withoutZone.toLowerCase());
  if (hextets === null) return trimmed;
  if (hextets.slice(0, 5).every((group) => group === "0000") && hextets[5] === "ffff") {
    const high = hextets[6] ?? "0000";
    const low = hextets[7] ?? "0000";
    return `${hexByte(high.slice(0, 2))}.${hexByte(high.slice(2))}.${hexByte(low.slice(0, 2))}.${hexByte(low.slice(2))}`;
  }
  return `${hextets.slice(0, 4).join(":")}/64`;
}
