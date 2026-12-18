import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addressFiles, ANDROID_MANIFEST } from "../scripts/boppin-link-addresses.ts";

interface Case {
  builds: string[];
  address: string;
  is: "claimed" | "opened without Auto-open" | "left to the browser";
}

const { cases } = JSON.parse(readFileSync(new URL("../cases/boppin-link-addresses.json", import.meta.url), "utf8")) as {
  cases: Case[];
};
const manifest = readFileSync(ANDROID_MANIFEST, "utf8");

// This is what makes `mise run check` fail on addresses the script hasn't written yet.
it("the claims and the boppin apps hold the addresses as libs/bop has them (mise run //libs/bop:addresses writes them)", () => {
  const written = new Map(addressFiles(manifest).map(([file]) => [file.pathname, readFileSync(file, "utf8")] as const));
  expect(written).toEqual(new Map(addressFiles(manifest).map(([file, content]) => [file.pathname, content] as const)));
});

interface Group {
  allow: boolean;
  path: string | null;
  query: string | null;
}

/** Android's globs, for the characters the claim uses: `.` is any character, and `*` and `+` repeat the one before. */
function glob(pattern: string, repeats: string): RegExp {
  const source = Array.from(pattern)
    .map((char) => (char === "." || repeats.includes(char) ? char : char.replace(/[$()+*?[\]\\^{|}]/g, "\\$&")))
    .join("");
  return new RegExp(`^${source}$`, "s");
}

function attribute(name: string, element: string): string | null {
  return new RegExp(`android:${name}="([^"]*)"`).exec(element)?.[1] ?? null;
}

// Robolectric reads no uri-relative-filter-group, so this reads the claim as Android 15 does
// (android.content.UriRelativeFilter in AOSP): the first group whose every pattern matches decides, a path is
// matched decoded, and a query pattern against each decoded item, split on & (or on ; when there is no &).
function android15Claims(address: string): boolean {
  const alias =
    /<activity-alias\s+android:name="\.ClaimedLinkLeavingAQueryOut"[\s\S]*?<\/activity-alias>/.exec(manifest)?.[0] ??
    "";
  const groups: Group[] = [
    ...alias.matchAll(
      /<uri-relative-filter-group android:allow="(true|false)">([\s\S]*?)<\/uri-relative-filter-group>/g,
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

  // Android 14 and older take every query: the boppin app's own test runs those.
  it.each(followed.map((one) => [`${one.address} → ${one.is}`, one] as const))("%s", (_, { address, is }) => {
    expect(android15Claims(address) ? "claimed" : "not claimed").toBe(is === "claimed" ? "claimed" : "not claimed");
  });
});
