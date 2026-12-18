import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import boppinLinkAddresses from "@boppin/bop/cases/boppin-link-addresses.json";
import { forWorker } from "./helpers";

const ORIGIN = "https://boppin.test";
const CLAIM_FILE = "/.well-known/apple-app-site-association";

/** The boppin app's bundle ID under the owner's Apple team, as registered in #94. */
const APP_ID = "UH6472V43Q.boppin";

interface Component {
  readonly "/"?: string;
  readonly "?"?: string | Readonly<Record<string, string>>;
  readonly exclude?: boolean;
}

interface Case {
  readonly builds: readonly string[];
  readonly address: string;
  readonly is: string;
}

const cases: readonly Case[] = boppinLinkAddresses.cases;

interface ClaimFile {
  readonly applinks: {
    readonly details: ReadonlyArray<{ readonly appIDs: readonly string[]; readonly components: readonly Component[] }>;
  };
}

function fetchClaimFile(): Promise<Response> {
  return env.TEST_ASSETS.fetch(`${ORIGIN}${CLAIM_FILE}`, { redirect: "manual" });
}

/** Apple's wildcards: `*` matches any run of characters, `?` any one. */
function matches(pattern: string | undefined, value: string): boolean {
  if (pattern === undefined) return true;
  const source = Array.from(pattern)
    .map((char) => (char === "*" ? ".*" : char === "?" ? "." : char.replaceAll(/[.+^${}()|[\]\\/]/gu, "\\$&")))
    .join("");
  return new RegExp(`^${source}$`, "u").test(value);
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
  return Object.entries(query ?? {}).every(([name, pattern]: readonly [string, string]) =>
    queryItemMatches(url, name, pattern),
  );
}

/** Whether iOS opens this address in the app: the first component that matches decides, and none matching means no. */
function claims(file: ClaimFile, address: string): boolean {
  const url = new URL(address, ORIGIN);
  const components = file.applinks.details
    .filter((detail) => detail.appIDs.includes(APP_ID))
    .flatMap((detail) => detail.components);
  const first = components.find((component) => componentMatches(component, url));
  return first !== undefined && first.exclude !== true;
}

function readClaimFile(): Promise<ClaimFile> {
  return fetchClaimFile().then((response) => response.json<ClaimFile>());
}

const said = ({ address, is }: Case) => [`${address} → ${is}`, address] as const;

describe("Apple's claim file", () => {
  it("is answered 200 as JSON, with no redirect", async () => {
    const response = await fetchClaimFile();
    expect(response.status).toBe(200);
    expect(response.headers.get("Location")).toBeNull();
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json\b/u);
  });

  // The rest of a case is the boppin app's to read: its host, its scheme, and an address the claim can't leave out.
  describe("claims the addresses the rule cases say", () => {
    const followed = forWorker(cases);

    it("has cases", () => {
      expect(followed.length).toBeGreaterThan(20);
    });

    it.each(followed.map((one) => [...said(one), one.is === "claimed"] as const))("%s", async (_, address, claimed) => {
      expect(claims(await readClaimFile(), address)).toBe(claimed);
    });
  });

  // Apple reads an empty value as an item that isn't there, so its claim takes these: the boppin app opens them with no Auto-open.
  const withAnEmptyValue = cases
    .filter(({ is }) => is === "opened without Auto-open")
    .filter(({ builds }) => !builds.includes("worker"));
  it.each(withAnEmptyValue.map((one) => said(one)))(
    "takes %s, with an empty value beside one that isn't",
    async (_, address) => {
      expect(claims(await readClaimFile(), address)).toBe(true);
    },
  );
});
