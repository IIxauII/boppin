// Node runs this with nothing built, so imports name their .ts files and reach only files Node can run as they are.
import {
  BOP_PAGE_ENDPOINT_NAMES,
  BOP_PAGE_FOLDER,
  BOPPIN_HOST,
  BROWSER_MEANING,
} from "../src/boppin-link-addresses.ts";
import { SHARE_ID_LENGTH } from "../src/share-ids.ts";

const REPO = new URL("../../../", import.meta.url);
export const APPLE_CLAIM = new URL("website/public/.well-known/apple-app-site-association", REPO);
export const ANDROID_MANIFEST = new URL("android/app/src/main/AndroidManifest.xml", REPO);
export const SWIFT = new URL("ios/BoppinKit/Sources/BoppinKit/BoppinLinkAddresses.swift", REPO);
export const KOTLIN = new URL("android/app/src/main/kotlin/de/boppin/BoppinLinkAddresses.kt", REPO);

const APPLE_APP_ID = "UH6472V43Q.boppin";

const SOURCE = "libs/bop/src/boppin-link-addresses.ts";
const WRITTEN_BY = `Written by \`mise run //libs/bop:addresses\` from ${SOURCE}: a change goes there.`;

export const MANIFEST_START = `<!-- ${WRITTEN_BY} -->`;
export const MANIFEST_END = "<!-- End of what mise run //libs/bop:addresses writes. -->";

type Json = string | number | boolean | { readonly [key: string]: Json };

function inline(value: Json): string {
  if (typeof value !== "object") return JSON.stringify(value);
  return `{ ${Object.entries(value)
    .map(([key, item]: readonly [string, Json]) => `${JSON.stringify(key)}: ${inline(item)}`)
    .join(", ")} }`;
}

// Apple's `?` matches a slash too, so the endpoints come first, and it reads a missing item as empty, so a pattern
// has to ask for a value (`?*`).
function appleClaim(): string {
  const bopPages = `/${BOP_PAGE_FOLDER}/*`;
  const components: Json[] = [
    ...BOP_PAGE_ENDPOINT_NAMES.map((name) => ({ "/": `${bopPages}/${name}`, exclude: true })),
    ...BROWSER_MEANING.map((name) => ({ "/": bopPages, "?": { [name]: "?*" }, exclude: true })),
    { "/": `/${BOP_PAGE_FOLDER}/${"?".repeat(SHARE_ID_LENGTH)}` },
  ];
  return `{
  "applinks": {
    "details": [
      {
        "appIDs": [${JSON.stringify(APPLE_APP_ID)}],
        "components": [
${components.map((component) => `          ${inline(component)}`).join(",\n")}
        ]
      }
    ]
  }
}
`;
}

function claimAlias(name: string, enabled: string, data: readonly string[], targetApi?: number): string {
  const target = targetApi === undefined ? "" : `\n            tools:targetApi="${targetApi}"`;
  return `        <activity-alias
            android:name=".${name}"
            android:enabled="@bool/${enabled}"
            android:exported="true"
            android:targetActivity=".MainActivity"${target}>
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" />
                <data android:host="${BOPPIN_HOST}" />
${data.map((line) => `                ${line}`).join("\n")}
            </intent-filter>
        </activity-alias>`;
}

const filterGroup = (allow: boolean, data: readonly string[]): string[] => [
  `<uri-relative-filter-group android:allow="${allow}">`,
  ...data.map((line) => `    ${line}`),
  "</uri-relative-filter-group>",
];

// The first group that matches decides, but a path outside the groups would be matched before them, so the path is
// in each group.
function androidClaim(): string {
  const path = `<data android:pathPattern="/${BOP_PAGE_FOLDER}/${".".repeat(SHARE_ID_LENGTH)}" />`;
  const leavingAQueryOut = [
    // Android matches a query pattern against each decoded item, not the whole query.
    ...BROWSER_MEANING.flatMap((name) =>
      filterGroup(false, [path, `<data android:queryAdvancedPattern="${name}=.+" />`]),
    ),
    ...filterGroup(true, [path]),
  ];
  return [
    `        ${MANIFEST_START}`,
    claimAlias("ClaimedLinkLeavingAQueryOut", "claimLeavesAQueryOut", leavingAQueryOut, 35),
    "",
    claimAlias("ClaimedLinkTakingEveryQuery", "claimTakesEveryQuery", [path]),
    `        ${MANIFEST_END}`,
  ].join("\n");
}

export function manifestWithClaim(manifest: string): string {
  const start = manifest.indexOf(MANIFEST_START);
  const end = manifest.indexOf(MANIFEST_END);
  if (start === -1 || end < start)
    throw new Error(`No claim between "${MANIFEST_START}" and "${MANIFEST_END}" in the Android manifest`);
  const lineStart = manifest.lastIndexOf("\n", start) + 1;
  return manifest.slice(0, lineStart) + androidClaim() + manifest.slice(end + MANIFEST_END.length);
}

const quotedSet = (names: readonly string[]): string => names.map((name) => JSON.stringify(name)).join(", ");

function swift(): string {
  return `// ${WRITTEN_BY}
// swift-format-ignore-file

enum BoppinLinkAddresses {
    static let host = ${JSON.stringify(BOPPIN_HOST)}
    static let bopPageFolder = ${JSON.stringify(BOP_PAGE_FOLDER)}
    static let shareIDLength = ${SHARE_ID_LENGTH}
    static let browserMeaning: Set<String> = [${quotedSet(BROWSER_MEANING)}]
}
`;
}

function kotlin(): string {
  return `// ${WRITTEN_BY}
package de.boppin

object BoppinLinkAddresses {
    const val HOST = ${JSON.stringify(BOPPIN_HOST)}
    const val BOP_PAGE_FOLDER = ${JSON.stringify(BOP_PAGE_FOLDER)}
    const val SHARE_ID_LENGTH = ${SHARE_ID_LENGTH}
    val BROWSER_MEANING: Set<String> = setOf(${quotedSet(BROWSER_MEANING)})
}
`;
}

export function addressFiles(manifest: string): Array<readonly [URL, string]> {
  return [
    [APPLE_CLAIM, appleClaim()],
    [ANDROID_MANIFEST, manifestWithClaim(manifest)],
    [SWIFT, swift()],
    [KOTLIN, kotlin()],
  ];
}
