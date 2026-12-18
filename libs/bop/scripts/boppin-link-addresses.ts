// Imports name their .ts files and reach only files Node can run as they are, so `node` runs
// write-addresses.ts with nothing built.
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

/** The boppin app's bundle ID under the owner's Apple team, as registered in #94. */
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

// Apple's `?` takes any one character, a slash too: the endpoints are left out first, or an ID of three characters
// would claim its Live links. An item counts only with a value (`?*`): Apple reads an item that isn't there as one
// with an empty value, so a pattern taking an empty value would leave out every address.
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
  // Tells Android's lint which Android the alias is on from, so it takes attributes as new as that.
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

// Android matches a query pattern against each item, decoded, and the first group that matches decides. A path
// outside the groups would be matched before them, so the path is in each group.
function androidClaim(): string {
  const path = `<data android:pathPattern="/${BOP_PAGE_FOLDER}/${".".repeat(SHARE_ID_LENGTH)}" />`;
  const leavingAQueryOut = [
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

/** The manifest with its claim written anew between the markers, the rest as it is. */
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

/// What a boppin link address is made of (\`../libs/bop/cases/boppin-link-addresses.json\`).
enum BoppinLinkAddresses {
    static let host = ${JSON.stringify(BOPPIN_HOST)}
    /// A bop page is at \`/s/<share ID>\`.
    static let bopPageFolder = ${JSON.stringify(BOP_PAGE_FOLDER)}
    static let shareIDLength = ${SHARE_ID_LENGTH}
    /// The query items that give a bop page's address its meaning in the browser, once one of an item's values isn't empty.
    static let browserMeaning: Set<String> = [${quotedSet(BROWSER_MEANING)}]
}
`;
}

function kotlin(): string {
  return `// ${WRITTEN_BY}
package de.boppin

/** What a boppin link address is made of (\`../libs/bop/cases/boppin-link-addresses.json\`). */
object BoppinLinkAddresses {
    const val HOST = ${JSON.stringify(BOPPIN_HOST)}

    /** A bop page is at \`/s/<share ID>\`. */
    const val BOP_PAGE_FOLDER = ${JSON.stringify(BOP_PAGE_FOLDER)}
    const val SHARE_ID_LENGTH = ${SHARE_ID_LENGTH}

    /** The query items that give a bop page's address its meaning in the browser, once one of an item's values isn't empty. */
    val BROWSER_MEANING: Set<String> = setOf(${quotedSet(BROWSER_MEANING)})
}
`;
}

/** Each file the script writes, with what it holds; the manifest's from the manifest as it is now. */
export function addressFiles(manifest: string): Array<readonly [URL, string]> {
  return [
    [APPLE_CLAIM, appleClaim()],
    [ANDROID_MANIFEST, manifestWithClaim(manifest)],
    [SWIFT, swift()],
    [KOTLIN, kotlin()],
  ];
}
