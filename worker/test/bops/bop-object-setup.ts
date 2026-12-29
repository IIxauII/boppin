import { env } from "cloudflare:workers";
import { expect } from "vitest";
import type { MusicAppLink, Recording } from "@boppin/bop";
import { listenTo, testStart } from "../bops";

export const ID = "Ab3dE9xZ";
export const LOOK = 35_000;
export { testStart as t0 } from "../bops";
export const recording = (): Recording => ({
  id: ID,
  isrc: "GBARL0600786",
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 213_573,
  artworkUrl: null,
  createdAt: testStart(),
  checkedAt: testStart(),
});
export const SPOTIFY: MusicAppLink = {
  musicApp: "spotify",
  trackId: "4uLU6hMCjMI75M1A2tKUQC",
  url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  match: "source",
};
export const APPLE: MusicAppLink = {
  musicApp: "apple",
  trackId: "1559885421",
  url: "https://music.apple.com/de/album/x/1559885420?i=1559885421",
  match: "fuzzy",
};

export const details = () => {
  const { id: _id, createdAt: _createdAt, ...rest } = recording();
  return rest;
};

export const object = () => env.BOPS.getByName(ID);

export const lock = (now: number, dueIfCheckedBy = now) => ({
  now,
  until: now + LOOK,
  forMusicApps: ["apple" as const],
  dueIfCheckedBy,
});

export const liveRequest = () =>
  new Request(`https://boppin.test/api/v1/bops/${ID}/live`, { headers: { Upgrade: "websocket" } });

export async function connect(): Promise<{ readonly messages: readonly unknown[]; readonly closed: Promise<void> }> {
  const response = await object().fetch(liveRequest());
  expect(response.status).toBe(101);
  return listenTo(response.webSocket!);
}

export const settle = () => scheduler.wait(20);
