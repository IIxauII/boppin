// Node runs this with nothing built, so imports name their .ts files and reach only files Node can run as they are.
import { readFileSync } from "node:fs";
import { withRegion } from "@boppin/look/region";
import { CATALOG } from "../src/catalog.ts";

export const REPO = new URL("../../../", import.meta.url);
export const SWIFT = "ios/BoppinKit/Sources/BoppinKit/MusicAppLinkHosts.swift";
export const KOTLIN = "android/app/src/main/kotlin/de/boppin/MusicAppLinkHosts.kt";
export const ANDROID_MANIFEST = "android/app/src/main/AndroidManifest.xml";

const WRITTEN_BY =
  "Written by `mise run //libs/catalog:marks` from CATALOG in libs/catalog/src/catalog.ts: a change goes there.";

const MANIFEST_START = `<!-- ${WRITTEN_BY} -->`;
const MANIFEST_END = "<!-- End of what mise run //libs/catalog:marks writes. -->";

const rows = (row: (id: string, hosts: string) => string): string =>
  CATALOG.map(({ id, linkHosts = [] }) =>
    row(JSON.stringify(id), linkHosts.map((host) => JSON.stringify(host)).join(", ")),
  ).join("\n");

function swift(): string {
  return `// ${WRITTEN_BY}
// swift-format-ignore-file

enum MusicAppLinkHosts {
    static let byMusicApp: [String: [String]] = [
${rows((id, hosts) => `        ${id}: [${hosts}],`)}
    ]
}
`;
}

function kotlin(): string {
  return `// ${WRITTEN_BY}
package de.boppin

object MusicAppLinkHosts {
    val BY_MUSIC_APP: Map<String, List<String>> =
        mapOf(
${rows((id, hosts) => `            ${id} to listOf(${hosts}),`)}
        )
}
`;
}

// Not verified, as only the hosts' owners could pass Android's check: each person adds the addresses instead.
function catching(): string {
  const hosts = CATALOG.flatMap(({ linkHosts = [] }) => linkHosts);
  return `            <intent-filter android:autoVerify="false">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" />
${hosts.map((host) => `                <data android:host="${host}" />`).join("\n")}
            </intent-filter>`;
}

export function linkHostFiles(): Map<string, string> {
  const manifest = readFileSync(new URL(ANDROID_MANIFEST, REPO), "utf8");
  return new Map([
    [SWIFT, swift()],
    [KOTLIN, kotlin()],
    [ANDROID_MANIFEST, withRegion(manifest, MANIFEST_START, MANIFEST_END, catching())],
  ]);
}
