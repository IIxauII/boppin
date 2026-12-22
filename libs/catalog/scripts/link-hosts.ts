// Node runs this with nothing built, so imports name their .ts files and reach only files Node can run as they are.
import { CATALOG } from "../src/catalog.ts";

export const REPO = new URL("../../../", import.meta.url);
export const SWIFT = "ios/BoppinKit/Sources/BoppinKit/MusicAppLinkHosts.swift";
export const KOTLIN = "android/app/src/main/kotlin/de/boppin/MusicAppLinkHosts.kt";

const WRITTEN_BY =
  "Written by `mise run //libs/catalog:marks` from CATALOG in libs/catalog/src/catalog.ts: a change goes there.";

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

export function linkHostFiles(): Map<string, string> {
  return new Map([
    [SWIFT, swift()],
    [KOTLIN, kotlin()],
  ]);
}
