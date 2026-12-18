/** Deezer for the tests of how boppin reaches it, over recorded answers. */
import { deezerLook } from "../../src/music-apps/deezer";
import { recordedFetcher, type Routes } from "../helpers";

export function deezer(routes: Routes) {
  const fake = recordedFetcher(routes);
  return { fake, look: deezerLook(fake.fetch) };
}

export const edited = (recording: string, changes: Readonly<Record<string, unknown>>) =>
  JSON.stringify({ ...JSON.parse(recording), ...changes });
