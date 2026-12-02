import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";

const ORIGIN = "https://boppin.test";
const CLAIM_FILE = "/.well-known/apple-app-site-association";

/** The boppin app's bundle ID under the owner's Apple team, as registered in #94. */
const APP_ID = "UH6472V43Q.boppin";

interface Component {
  "/"?: string;
  "?"?: string | Record<string, string>;
  exclude?: boolean;
}

interface ClaimFile {
  applinks: { details: Array<{ appIDs: string[]; components: Component[] }> };
}

function fetchClaimFile(): Promise<Response> {
  return env.TEST_ASSETS.fetch(`${ORIGIN}${CLAIM_FILE}`, { redirect: "manual" });
}

/** Apple's wildcards: `*` matches any run of characters, `?` any one. */
function matches(pattern: string | undefined, value: string): boolean {
  if (pattern === undefined) return true;
  const source = [...pattern].map((char) => (char === "*" ? ".*" : char === "?" ? "." : char.replace(/[.+^${}()|[\]\\/]/g, "\\$&"))).join("");
  return new RegExp(`^${source}$`).test(value);
}

function componentMatches(component: Component, url: URL): boolean {
  if (!matches(component["/"], url.pathname)) return false;
  const query = component["?"];
  if (typeof query === "string") return matches(query, url.search.slice(1));
  return Object.entries(query ?? {}).every(([name, pattern]) => url.searchParams.has(name) && matches(pattern, url.searchParams.get(name) ?? ""));
}

/** Whether iOS opens this address in the app: the first component that matches decides, and none matching means no. */
function claims(file: ClaimFile, address: string): boolean {
  const url = new URL(address, ORIGIN);
  const components = file.applinks.details.filter((detail) => detail.appIDs.includes(APP_ID)).flatMap((detail) => detail.components);
  const first = components.find((component) => componentMatches(component, url));
  return first !== undefined && first.exclude !== true;
}

describe("Apple's claim file", () => {
  it("is answered 200 as JSON, with no redirect", async () => {
    const response = await fetchClaimFile();
    expect(response.status).toBe(200);
    expect(response.headers.get("Location")).toBeNull();
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json\b/);
  });

  it("claims a bop's short link for the boppin app", async () => {
    const file = await fetchClaimFile().then((response) => response.json<ClaimFile>());
    expect(claims(file, "/s/AbCd1234")).toBe(true);
    expect(claims(file, "/s/AbCd1234?switched=1")).toBe(true);
  });

  it.each([
    ["a Saved music app chosen on the page", "/s/AbCd1234?music-app=spotify"],
    ["the Maker's own first look", "/s/AbCd1234?made=1"],
    ["a bop shown without Auto-open", "/s/AbCd1234?show=1"],
    ["the page after saving a music app", "/s/AbCd1234?show=1&saved=spotify"],
    ["the Live links", "/s/AbCd1234/live"],
    ["the links as JSON", "/s/AbCd1234/links"],
    ["the Paste box", "/"],
    ["anything that is no short link", "/change?music-app=spotify"],
  ])("leaves out %s (%s)", async (_, address) => {
    const file = await fetchClaimFile().then((response) => response.json<ClaimFile>());
    expect(claims(file, address)).toBe(false);
  });
});
