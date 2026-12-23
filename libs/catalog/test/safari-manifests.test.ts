import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { REPO } from "../scripts/link-hosts.ts";
import { SAFARI_DEBUG_MANIFEST, SAFARI_MANIFEST, safariManifests } from "../scripts/safari-manifests.ts";
import { CATALOG } from "../src/catalog.ts";

const files = safariManifests();
const linkHosts = CATALOG.flatMap(({ linkHosts: hosts = [] }) => hosts.map((host) => `https://${host}/*`));
const STAND_IN = "http://localhost/song-page*";

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, REPO), "utf8"));

it.each([...files.keys()])("%s is as the Catalog has it (mise run //libs/catalog:marks writes it)", (path) => {
  expect(readFileSync(new URL(path, REPO), "utf8")).toBe(files.get(path));
});

it("the Safari extension runs on the Catalog's link hosts and nowhere else, before the page shows", () => {
  const manifest = read(SAFARI_MANIFEST);
  expect(manifest).toMatchObject({
    permissions: ["nativeMessaging", "storage"],
    host_permissions: linkHosts,
    content_scripts: [{ matches: linkHosts, exclude_matches: ["https://bandcamp.com/*"], run_at: "document_start" }],
  });
  expect(manifest).not.toHaveProperty("optional_host_permissions");
});

it("only a Debug build's also runs on the stand-in's song page", () => {
  const hosts = [...linkHosts, STAND_IN];
  expect(read(SAFARI_DEBUG_MANIFEST)).toMatchObject({ host_permissions: hosts, content_scripts: [{ matches: hosts }] });
});
