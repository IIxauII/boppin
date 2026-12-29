import { applyD1Migrations, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { BopsObject as BopsObjectBase } from "../src/bops/bop-object";
import { bopStore, type BopStore } from "../src/bops/bop-store";
import type { Log } from "../src/lib/log";
import { lookParts } from "../src/looks/look-parts";
import type { AnyFinder } from "../src/music-apps/finder-types";
import type { Bop, MusicAppLink, Recording } from "@boppin/bop";
import type { MusicAppId } from "@boppin/catalog";
import type { TrackMeta } from "../src/lib/types";
import { linesBase, linesWaiting, resetLines } from "./lines";

let began = Date.now();
let migrated = false;
let cleanupScope: "none" | "bops" | "looks" = "none";
const activeIndexTriggers = new Set<string>();
const activeBops = new Map<string, DurableObjectId>();

function trackBop(id: DurableObjectId): void {
  markBopsUsed();
  activeBops.set(id.toString(), id);
}

// Tracks active BopsObject IDs so resetBops and looksEnded stay O(active) across reused pool workers.
export class BopsObject extends BopsObjectBase {
  constructor(ctx: DurableObjectState, workerEnv: Env) {
    super(ctx, workerEnv);
    trackBop(ctx.id);
  }

  override record(...args: Readonly<Parameters<BopsObjectBase["record"]>>): ReturnType<BopsObjectBase["record"]> {
    trackBop(this.ctx.id);
    return super.record(...args);
  }
}

export async function ensureMigrated(): Promise<void> {
  if (migrated) return;
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  migrated = true;
}

export function markLooksUsed(): void {
  cleanupScope = "looks";
}

function markBopsUsed(): void {
  if (cleanupScope === "none") cleanupScope = "bops";
}

export async function resetAfterFile(): Promise<void> {
  const scope = cleanupScope;
  if (scope === "none") return;
  try {
    if (scope === "looks") await looksEnded();
  } finally {
    try {
      await resetBops();
    } finally {
      cleanupScope = "none";
    }
  }
}

/**
 * A test's clock starts here, not at a fixed time: alarms and lines go by the runtime's time, so a look lock taken on a
 * clock more than 35 s behind has run out already, and a day behind, a line's failure no longer moves the check back.
 */
export function testStart(): number {
  return began;
}

export function testBopStore(
  now: () => number = testStart,
  log: Log = () => {},
  finders?: readonly AnyFinder[],
): BopStore {
  markBopsUsed();
  if (finders !== undefined) return bopStore({ db: env.DB, bops: env.BOPS, lines: env.LINES, finders, now, log });
  const { allFinders, secrets } = linesBase(env);
  return lookParts(env, { allFinders, secrets, now, log }).store();
}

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

/** Writes past the store's rules, as an older boppin did, and not into the index, so the bop is found by ID only. */
export async function storeRows(recording: Recording, links: readonly MusicAppLink[]): Promise<void> {
  markBopsUsed();
  await env.BOPS.getByName(recording.id).record(recording, links, null);
}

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

/** A look still running when its test file ends fails the run in vitest's teardown. */
export async function looksEnded(timeoutMs = 5_000): Promise<void> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const ids = [...activeBops.values()];
    const running = await Promise.all(
      ids.map((id) =>
        runInDurableObject(env.BOPS.get(id), async (_, state) => (await state.storage.getAlarm()) !== null),
      ),
    );
    if (!running.includes(true) && !(await linesWaiting())) return;
    await scheduler.wait(25);
  }
  // Shows only while `timeoutMs` is under vitest's 10 s hook timeout.
  throw new Error("a look never ended");
}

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

export async function resetBops(): Promise<void> {
  markBopsUsed();
  await resetLines();
  if (activeIndexTriggers.size > 0) {
    await env.DB.batch([...activeIndexTriggers].map((name) => env.DB.prepare(`DROP TRIGGER IF EXISTS ${name}`)));
    activeIndexTriggers.clear();
  }
  await env.DB.batch(
    ["bop_by_isrc", "bop_by_track", "bop_by_pasted_link"].map((table) => env.DB.prepare(`DELETE FROM ${table}`)),
  );
  const ids = [...activeBops.values()];
  await Promise.all(
    ids.map(async (id) => {
      await runInDurableObject(env.BOPS.get(id), async (_, state) => {
        for (const socket of state.getWebSockets()) socket.close(1000, "test reset");
        await state.storage.deleteAlarm();
        await state.storage.deleteAll();
      });
      activeBops.delete(id.toString());
    }),
  );
  began = Date.now();
}

export type FailingTable =
  | { readonly index: "bop_by_isrc" | "bop_by_track" | "bop_by_pasted_link" }
  | { readonly bop: string; readonly table: "bop" | "link" };

export async function failWrites(
  where: FailingTable,
  event: "INSERT" | "UPDATE",
  when = "1",
): Promise<() => Promise<void>> {
  markBopsUsed();
  const table = "index" in where ? where.index : where.table;
  const name = `fail_${table}_${event.toLowerCase()}`;
  const create = `CREATE TRIGGER ${name} BEFORE ${event} ON ${table} WHEN ${when} BEGIN SELECT RAISE(ABORT, 'the store is down'); END`;
  const drop = `DROP TRIGGER IF EXISTS ${name}`;
  if ("index" in where) {
    await env.DB.prepare(create).run();
    activeIndexTriggers.add(name);
    return async () => {
      await env.DB.prepare(drop).run();
      activeIndexTriggers.delete(name);
    };
  }
  const stub = env.BOPS.getByName(where.bop);
  trackBop(stub.id);
  await runInDurableObject(stub, (_, state) => state.storage.sql.exec(create));
  return async () => {
    await runInDurableObject(stub, (_, state) => state.storage.sql.exec(drop));
  };
}
