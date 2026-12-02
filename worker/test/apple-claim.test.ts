import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { newShareId } from "@boppin/bop";
import { arrivalUrl } from "@boppin/website";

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

/** Apple reads an absent query item as one with an empty value, and a repeated one must match in every instance (WWDC 2019, session 717). */
function queryItemMatches(url: URL, name: string, pattern: string): boolean {
  const values = url.searchParams.getAll(name);
  return (values.length === 0 ? [""] : values).every((value) => matches(pattern, value));
}

function componentMatches(component: Component, url: URL): boolean {
  if (!matches(component["/"], url.pathname)) return false;
  const query = component["?"];
  if (typeof query === "string") return matches(query, url.search.slice(1));
  return Object.entries(query ?? {}).every(([name, pattern]) => queryItemMatches(url, name, pattern));
}

/** Whether iOS opens this address in the app: the first component that matches decides, and none matching means no. */
function claims(file: ClaimFile, address: string): boolean {
  const url = new URL(address, ORIGIN);
  const components = file.applinks.details.filter((detail) => detail.appIDs.includes(APP_ID)).flatMap((detail) => detail.components);
  const first = components.find((component) => componentMatches(component, url));
  return first !== undefined && first.exclude !== true;
}

function readClaimFile(): Promise<ClaimFile> {
  return fetchClaimFile().then((response) => response.json<ClaimFile>());
}

describe("Apple's claim file", () => {
  const id = newShareId();

  it("is answered 200 as JSON, with no redirect", async () => {
    const response = await fetchClaimFile();
    expect(response.status).toBe(200);
    expect(response.headers.get("Location")).toBeNull();
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json\b/);
  });

  it("claims a bop's short link for the boppin app", async () => {
    expect(claims(await readClaimFile(), `/s/${id}`)).toBe(true);
  });

  it.each([
    ["a Saved music app chosen on the page", `/s/${id}?music-app=spotify`],
    ["the Maker's arrival", arrivalUrl(id)],
    ["a bop shown without Auto-open", `/s/${id}?show=1`],
    ["the page after saving a music app", `/s/${id}?show=1&saved=spotify`],
    ["the Live links", `/s/${id}/live`],
    ["the links as JSON", `/s/${id}/links`],
    ["the Paste box", "/"],
    ["anything that is no short link", "/change?music-app=spotify"],
  ])("leaves out %s", async (_, address) => {
    expect(claims(await readClaimFile(), address)).toBe(false);
  });
});
