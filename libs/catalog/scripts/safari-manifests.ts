import { CATALOG } from "../src/catalog.ts";
import { SAFARI_ICONS } from "./safari-icons.ts";

export const SAFARI_MANIFEST = "ios/SafariExtension/manifests/release/manifest.json";
/** A Debug build also runs on the page tools/stand-in/ serves in the place of a music app's. */
export const SAFARI_DEBUG_MANIFEST = "ios/SafariExtension/manifests/debug/manifest.json";

const HOSTS = CATALOG.flatMap(({ linkHosts = [] }) => linkHosts);
const WILDCARD = "*.";

const pages = (host: string): string => `https://${host}/*`;

function manifest(more: readonly string[]): string {
  const matches = [...HOSTS.map((host) => pages(host)), ...more];
  const extension = {
    manifest_version: 3,
    name: "boppin",
    description: "__MSG_extensionDescription__",
    version: "1.0",
    default_locale: "en",
    // Apple refuses an upload whose manifest names none.
    icons: Object.fromEntries(SAFARI_ICONS),
    permissions: ["nativeMessaging", "storage"],
    host_permissions: matches,
    background: { scripts: ["background.js"], persistent: false },
    content_scripts: [
      {
        matches,
        // A match pattern's wildcard also takes the bare domain, which the Catalog's doesn't.
        exclude_matches: HOSTS.filter((host) => host.startsWith(WILDCARD)).map((host) =>
          pages(host.slice(WILDCARD.length)),
        ),
        js: ["look.js", "plainly-no-song.js", "cover.js"],
        run_at: "document_start",
      },
    ],
  };
  return `${JSON.stringify(extension, null, 2)}\n`;
}

export function safariManifests(): Map<string, string> {
  return new Map([
    [SAFARI_MANIFEST, manifest([])],
    [SAFARI_DEBUG_MANIFEST, manifest(["http://localhost/song-page*"])],
  ]);
}
