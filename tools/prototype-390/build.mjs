// PROTOTYPE for #390, never merged. Writes the throwaway extension for one browser.
// usage: node build.mjs <chromium|safari|firefox|firefox-android> <out folder> [https link the rule goes to]
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export const addresses = (target) =>
  target === "firefox-android"
    ? { senders: ["http://10.0.2.2:8787"], boppin: "http://localhost:8788", saved: "https://example.com/song/1?c=rule-direct" }
    : { senders: ["https://open.sender.test", "https://play.second-sender.test"], boppin: "https://go.boppin-like.test", saved: "https://song.saved.test/song/1?c=rule-direct" };

export const build = (target, out, direct) => {
  const { senders, boppin, saved } = addresses(target);
  const bare = (origin) => origin.replace(/:\d+$/, "");
  const hosts = [...senders, boppin].map((origin) => bare(origin) + "/*").concat(direct ? [new URL(direct).origin + "/*"] : [], target === "firefox-android" ? ["https://example.com/*"] : ["https://song.saved.test/*"]);
  mkdirSync(out, { recursive: true });
  for (const file of ["content.js", "background.js"]) cpSync(join(here, "extension", file), join(out, file));
  writeFileSync(join(out, "config.js"), "var BOPPIN = " + JSON.stringify(boppin) + ";\n");
  const from = senders[0].replaceAll(".", "\\.");
  writeFileSync(join(out, "rules.json"), JSON.stringify([
    { id: 1, action: { type: "redirect", redirect: { url: direct ?? saved } }, condition: { regexFilter: "^" + from + "/direct/.*", resourceTypes: ["main_frame"] } },
    { id: 2, action: { type: "redirect", redirect: { regexSubstitution: boppin + "/open/\\0" } }, condition: { regexFilter: "^" + from + "/bounced/.*", resourceTypes: ["main_frame"] } },
  ], null, 1));
  const firefox = target.startsWith("firefox");
  const permissions = ["storage", "declarativeNetRequestWithHostAccess"];
  const manifest = {
    name: "boppin",
    version: "0.390",
    description: "PROTOTYPE for #390: sends a music app's page on to the Saved music app.",
    content_scripts: [{ matches: senders.map((origin) => bare(origin) + "/track/*"), js: ["config.js", "content.js"], run_at: "document_start" }],
    declarative_net_request: { rule_resources: [{ id: "rules", enabled: true, path: "rules.json" }] },
    ...(firefox
      ? { manifest_version: 2, permissions: [...permissions, ...hosts], background: { scripts: ["config.js", "background.js"] }, browser_specific_settings: { gecko: { id: "prototype390@boppin.test", data_collection_permissions: { required: ["none"] } }, gecko_android: {} } }
      : { manifest_version: 3, permissions, host_permissions: hosts, background: target === "safari" ? { scripts: ["config.js", "background.js"], persistent: false } : { service_worker: "background.js" } }),
  };
  writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 1));
};

if (process.argv[1] === fileURLToPath(import.meta.url)) build(process.argv[2], process.argv[3], process.argv[4]);
