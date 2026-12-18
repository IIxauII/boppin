export const ASSET_INFO = { author: "xcode", version: 1 };

/** As Xcode writes it, so opening the project in Xcode leaves the file as it is. */
export function xcodeJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2).replaceAll(/^(\s*"[^"]*"):/gmu, "$1 :")}\n`;
}
