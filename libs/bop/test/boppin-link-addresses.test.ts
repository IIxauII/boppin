import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import boppinLinkAddresses from "../cases/boppin-link-addresses.json";
import { addressFiles, ANDROID_MANIFEST } from "../scripts/boppin-link-addresses.ts";
import { bopPagePath } from "../src";

interface Case {
  readonly address: string;
  readonly is: string;
  readonly builds: readonly string[];
}

const cases: readonly Case[] = boppinLinkAddresses.cases;
const manifest = readFileSync(ANDROID_MANIFEST, "utf8");

it("the claims and the boppin apps hold the addresses as libs/bop has them (mise run //libs/bop:addresses writes them)", () => {
  const written = new Map(addressFiles(manifest).map(([file]) => [file.pathname, readFileSync(file, "utf8")] as const));
  expect(written).toEqual(new Map(addressFiles(manifest).map(([file, content]) => [file.pathname, content] as const)));
});

interface Group {
  readonly allow: boolean;
  readonly path: string | null;
  readonly query: string | null;
}

/** In Android's patterns `.` is any character, and `*` and `+` repeat the one before. */
function glob(pattern: string, repeats: string): RegExp {
  const source = Array.from(pattern)
    .map((char) => (char === "." || repeats.includes(char) ? char : char.replaceAll(/[$()+*?[\]\\^{|}]/gu, "\\$&")))
    .join("");
  return new RegExp(`^${source}$`, "su");
}

function attribute(name: string, element: string): string | null {
  return new RegExp(`android:${name}="([^"]*)"`, "u").exec(element)?.[1] ?? null;
}

// Robolectric reads no uri-relative-filter-group, so this reads the claim as Android 15 does
// (android.content.UriRelativeFilter in AOSP).
function android15Claims(address: string): boolean {
  const alias =
    /<activity-alias\s+android:name="\.ClaimedLinkLeavingAQueryOut"[\s\S]*?<\/activity-alias>/u.exec(manifest)?.[0] ??
    "";
  const groups: Group[] = [
    ...alias.matchAll(
      /<uri-relative-filter-group android:allow="(true|false)">([\s\S]*?)<\/uri-relative-filter-group>/gu,
    ),
  ].map(([, allow, body = ""]) => ({
    allow: allow === "true",
    path: attribute("pathPattern", body),
    query: attribute("queryAdvancedPattern", body),
  }));
  const url = new URL(address);
  if (url.protocol !== `${attribute("scheme", alias)}:` || url.hostname !== attribute("host", alias)?.toLowerCase())
    return false;
  const path = decodeURIComponent(url.pathname);
  const query = url.search === "" ? null : decodeURIComponent(url.search.slice(1));
  const items = query === null ? [] : query.includes("&") ? query.split("&") : query.split(";");
  const first = groups.find(
    ({ path: pathPattern, query: queryPattern }) =>
      (pathPattern === null || glob(pathPattern, "*").test(path)) &&
      (queryPattern === null || items.some((item) => glob(queryPattern, "*+").test(item))),
  );
  return first?.allow === true;
}

describe("the Android manifest's claim from Android 15", () => {
  const followed = cases.filter(({ builds }) => builds.includes("android"));

  it("has cases", () => {
    expect(followed.length).toBeGreaterThan(20);
  });

  it.each(followed.map((one) => [`${one.address} → ${one.is}`, one] as const))("%s", (_, { address, is }) => {
    expect(android15Claims(address)).toBe(is.startsWith("claimed"));
  });
});

describe("bopPagePath", () => {
  it("builds the path for a valid 8-character share ID", () => {
    expect(bopPagePath("Ab3dE9xZ")).toBe("/s/Ab3dE9xZ");
  });

  it.each(["", "short", "../admin", "Ab3dE9x!", "Ab3dE9xZ1"])("rejects the invalid share ID %j", (id) => {
    expect(() => bopPagePath(id)).toThrow(RangeError);
  });
});
