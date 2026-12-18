import { listDurableObjectIds, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { bopStore, type BopStore } from "../src/bop-store";
import type { Log } from "../src/lib/log";
import { lookParts } from "../src/look-parts";
import type { AnyFinder } from "../src/real-links";
import type { Bop, MusicAppLink, Recording } from "@boppin/bop";
import type { MusicAppId } from "@boppin/catalog";
import type { TrackMeta } from "../src/types";
import { linesBase, linesWaiting, resetLines } from "./lines";

let began = Date.now();

/**
 * The runtime's time when the test began (`resetBops`): where a test's clock starts, to be stepped
 * forward from there. A bop and a line go by the runtime's time in ways no clock handed to a store
 * changes: the look lock is the alarm of the bop's object, the object answers a bop page's
 * socket by `Date.now`, and a line stamps a failed answer by `Date.now`. So a lock taken on a
 * clock more than its 35 s behind has run out as it is taken, and on one a day behind a line's
 * failure no longer moves the bop's check back. The seconds a test itself takes are inside both.
 */
export function testStart(): number {
  return began;
}

export function testBopStore(
  now: () => number = testStart,
  log: Log = () => {},
  /** Already switched on. Without them, the ones the tests' lines go by. */
  finders?: readonly AnyFinder[],
): BopStore {
  if (finders !== undefined) return bopStore({ db: env.DB, bops: env.BOPS, lines: env.LINES, finders, now, log });
  const { allFinders, secrets } = linesBase(env);
  return lookParts(env, { allFinders, secrets, now, log }).store();
}

/** A link found for a song, for a test that only asks whether the music app has one. */
export function foundLink(musicApp: MusicAppId): MusicAppLink {
  return { musicApp, trackId: "1", url: `https://example.test/${musicApp}`, match: "fuzzy" };
}

export async function seedBop(meta: TrackMeta, link: MusicAppLink): Promise<Bop> {
  const { bop } = await testBopStore().recordPaste({
    source: { meta, link },
    links: [],
    details: {},
    failed: false,
    pastedLinks: [],
  });
  return bop;
}

/**
 * Past the store's rules, as an older boppin stored them: any links, search rows included. Nothing
 * goes into the index, so it is found by ID only.
 */
export async function storeRows(recording: Recording, links: readonly MusicAppLink[]): Promise<void> {
  await env.BOPS.getByName(recording.id).record(recording, links, null);
}

/** Each link's match, by its music app. */
export function matches(bop: { readonly links: readonly MusicAppLink[] }): Record<string, string> {
  return Object.fromEntries(bop.links.map((link) => [link.musicApp, link.match]));
}

export async function storedMatches(id: string): Promise<Record<string, string>> {
  const stored = await env.BOPS.getByName(id).read();
  return Object.fromEntries((stored?.links ?? []).map((link) => [link.musicApp, link.match]));
}

export function storedSize(id: string): Promise<number> {
  return runInDurableObject(env.BOPS.getByName(id), (_, state) => state.storage.sql.databaseSize);
}

export function storedTables(id: string): Promise<string[]> {
  return runInDurableObject(env.BOPS.getByName(id), (_, state) =>
    state.storage.sql
      .exec<{ readonly name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
      .toArray()
      .map((row) => row.name),
  );
}

/**
 * Until every bop's look has ended, its queued finders' answers included, and the lines have
 * drained. A bop holds its alarm from the look's start to its end. This is for a look a test
 * can't await, such as one after the Worker's answer: a look still running when its file ends
 * fails the run in vitest's teardown, so each module the paste tests share waits here after a file's last test. Under vitest's 10 s hook timeout, so this error shows.
 */
export async function looksEnded(timeoutMs = 5_000): Promise<void> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const ids = await listDurableObjectIds(env.BOPS);
    const running = await Promise.all(
      ids.map((id) =>
        runInDurableObject(env.BOPS.get(id), async (_, state) => (await state.storage.getAlarm()) !== null),
      ),
    );
    if (!running.includes(true) && !(await linesWaiting())) return;
    await scheduler.wait(25);
  }
  throw new Error("a look never ended");
}

/** Accepts a socket the bop's object answered with, keeping each message it sends. */
export function listenTo(socket: WebSocket): { messages: unknown[]; closed: Promise<void> } {
  const messages: unknown[] = [];
  const closed = new Promise<void>((resolve) => {
    socket.addEventListener("close", () => {
      resolve();
    });
  });
  socket.addEventListener("message", ({ data }) => {
    messages.push(typeof data === "string" ? JSON.parse(data) : data);
  });
  socket.accept();
  return { messages, closed };
}

/** Also empties the lines, which answer into the bops, and starts the test's time (`testStart`). */
export async function resetBops(): Promise<void> {
  await resetLines();
  await env.DB.batch(
    ["bop_by_isrc", "bop_by_track", "bop_by_pasted_link"].map((table) => env.DB.prepare(`DELETE FROM ${table}`)),
  );
  const ids = await listDurableObjectIds(env.BOPS);
  await Promise.all(
    ids.map((id) =>
      runInDurableObject(env.BOPS.get(id), async (_, state) => {
        await state.storage.deleteAlarm();
        await state.storage.deleteAll();
      }),
    ),
  );
  began = Date.now();
}

export type FailingTable =
  | { readonly index: "bop_by_isrc" | "bop_by_track" | "bop_by_pasted_link" }
  | { readonly bop: string; readonly table: "bop" | "link" };

/** `when` is a trigger's WHEN clause over NEW. */
export async function failWrites(
  where: FailingTable,
  event: "INSERT" | "UPDATE",
  when = "1",
): Promise<() => Promise<void>> {
  const table = "index" in where ? where.index : where.table;
  const name = `fail_${table}_${event.toLowerCase()}`;
  const create = `CREATE TRIGGER ${name} BEFORE ${event} ON ${table} WHEN ${when} BEGIN SELECT RAISE(ABORT, 'the store is down'); END`;
  const drop = `DROP TRIGGER IF EXISTS ${name}`;
  if ("index" in where) {
    await env.DB.prepare(create).run();
    return async () => {
      await env.DB.prepare(drop).run();
    };
  }
  const stub = env.BOPS.getByName(where.bop);
  await runInDurableObject(stub, (_, state) => state.storage.sql.exec(create));
  return async () => {
    await runInDurableObject(stub, (_, state) => state.storage.sql.exec(drop));
  };
}
