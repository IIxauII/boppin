import { env } from "cloudflare:workers";
import { expect } from "vitest";
import type { MusicAppLink, Recording } from "@boppin/bop";
import { listenTo } from "../bops";

export const T0 = Date.now();
export const LOOK = 35_000;
export const RECORDING: Recording = {
  id: "Ab3dE9xZ",
  isrc: "GBARL0600786",
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 213_573,
  artworkUrl: null,
  createdAt: T0,
  checkedAt: T0,
};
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

const { id: _id, createdAt: _createdAt, ...details } = RECORDING;
export const DETAILS = details;

export const object = () => env.BOPS.getByName(RECORDING.id);

export const lock = (now: number, dueIfCheckedBy = now) => ({
  now,
  until: now + LOOK,
  forMusicApps: ["apple" as const],
  dueIfCheckedBy,
});

export const liveRequest = () =>
  new Request(`https://boppin.test/api/v1/bops/${RECORDING.id}/live`, { headers: { Upgrade: "websocket" } });

export async function connect(): Promise<{ readonly messages: readonly unknown[]; readonly closed: Promise<void> }> {
  const response = await object().fetch(liveRequest());
  expect(response.status).toBe(101);
  return listenTo(response.webSocket!);
}

export const settle = () => scheduler.wait(20);
