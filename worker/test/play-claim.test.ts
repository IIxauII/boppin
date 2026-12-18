import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { textLike } from "./matchers";

const ORIGIN = "https://boppin.test";
const CLAIM_FILE = "/.well-known/assetlinks.json";

const PACKAGE_NAME = "de.boppin";
const HANDLE_ALL_URLS = "delegate_permission/common.handle_all_urls";
const FINGERPRINT_FORMAT = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/u;
/** The release run's key: Play re-signs what phones get with its own, so a claim naming this one fails. */
const UPLOAD_KEY = "29:6E:E1:56:29:87:1F:10:3B:F0:26:FD:BC:96:3E:4B:A9:13:05:72:D6:3A:38:0A:68:21:C4:37:FF:F0:3A:E7";

interface Statement {
  readonly relation: readonly string[];
  readonly target: {
    readonly namespace: string;
    readonly package_name: string;
    readonly sha256_cert_fingerprints: readonly string[];
  };
}

function fetchClaimFile(): Promise<Response> {
  return env.TEST_ASSETS.fetch(`${ORIGIN}${CLAIM_FILE}`, { redirect: "manual" });
}

function readStatements(): Promise<Statement[]> {
  return fetchClaimFile().then((response) => response.json<Statement[]>());
}

describe("Play's claim file", () => {
  it("is answered 200 as JSON, with no redirect", async () => {
    const response = await fetchClaimFile();
    expect(response.status).toBe(200);
    expect(response.headers.get("Location")).toBeNull();
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json\b/u);
  });

  // Play signs a new app with three keys and its help asks for all of them here: a classical one for Android 16 and
  // older, and a classical and a post-quantum one whose hybrid signature Android 17 and newer check.
  it("names the boppin app under the handle_all_urls relation, with Play's three keys", async () => {
    const fingerprint = textLike(FINGERPRINT_FORMAT);
    expect(await readStatements()).toEqual([
      {
        relation: [HANDLE_ALL_URLS],
        target: {
          namespace: "android_app",
          package_name: PACKAGE_NAME,
          // No debug build is named: a phone gets the boppin app from Play only.
          sha256_cert_fingerprints: [fingerprint, fingerprint, fingerprint],
        },
      },
    ]);
  });

  it("names Play's app signing keys, not the upload key", async () => {
    const fingerprints = (await readStatements()).flatMap((statement) => statement.target.sha256_cert_fingerprints);
    expect(fingerprints).not.toContain(UPLOAD_KEY);
  });
});
