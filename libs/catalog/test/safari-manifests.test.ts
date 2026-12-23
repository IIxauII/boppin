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

it.each([SAFARI_MANIFEST, SAFARI_DEBUG_MANIFEST])("%s names an icon in each size Apple asks for", (path) => {
  expect(read(path)).toMatchObject({
    icons: {
      "48": "images/icon-48.png",
      "64": "images/icon-64.png",
      "96": "images/icon-96.png",
      "128": "images/icon-128.png",
      "256": "images/icon-256.png",
      "512": "images/icon-512.png",
    },
  });
});

it("only a Debug build's also runs on the stand-in's song page", () => {
  const hosts = [...linkHosts, STAND_IN];
  expect(read(SAFARI_DEBUG_MANIFEST)).toMatchObject({ host_permissions: hosts, content_scripts: [{ matches: hosts }] });
});
