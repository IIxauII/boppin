import type { MusicAppId } from "@boppin/catalog";
import { isRealMatch, type MusicAppLink } from "@boppin/bop";
import { describe, type Log } from "./lib/log";

/**
 * D1's index of which bop an ISRC, a track or a pasted link leads to.
 *
 * The ISRC row is what makes two pastes of one song one bop; the track and pasted-link rows are
 * shortcuts, written after the bop's object, so a lost one only means the next paste falls through
 * to the ISRC. That's why a failed shortcut write is logged and doesn't fail the operation.
 */
export interface BopIndex {
  /** The bop of the first that has one. */
  readonly idByIsrcs: (isrcs: readonly string[]) => Promise<string | null>;
  readonly idByTrack: (musicApp: MusicAppId, trackId: string) => Promise<string | null>;
  readonly idByPastedLink: (link: string) => Promise<string | null>;
  /**
   * The bop of the first of `isrcs` already claimed, or else `id`; every one not yet claimed goes
   * to that bop. One batch is one transaction, so two pastes claiming the same song's ISRCs at the
   * same moment can't each take some of them: the later one finds the earlier one's bop.
   */
  readonly claimIsrcs: (isrcs: readonly string[], id: string) => Promise<string>;
  /** A track already leading to a bop stays with it; a pasted link moves to the bop it was last found or made from. */
  readonly add: (id: string, links: readonly MusicAppLink[], pastedLinks: readonly string[]) => Promise<void>;
}

export function bopIndex(db: D1Database, log: Log): BopIndex {
  const idBy = async (sql: string, ...args: readonly string[]): Promise<string | null> =>
    (
      await db
        .prepare(sql)
        .bind(...args)
        .first<{ bop_id: string }>()
    )?.bop_id ?? null;

  return {
    idByIsrcs: (isrcs) => idBy(`SELECT ${FIRST_OWNER}`, JSON.stringify(isrcs)),
    idByTrack: (musicApp, trackId) =>
      idBy("SELECT bop_id FROM bop_by_track WHERE music_app = ? AND track_id = ?", musicApp, trackId),
    idByPastedLink: (link) => idBy("SELECT bop_id FROM bop_by_pasted_link WHERE link = ?", link),
    claimIsrcs: (isrcs, id) => claimIsrcs(db, isrcs, id),
    async add(id, links, pastedLinks) {
      const statements = [...trackRows(db, id, links), ...pastedLinkRows(db, id, pastedLinks)];
      if (statements.length === 0) return;
      try {
        await db.batch(statements);
      } catch (error) {
        log({ event: "index_write_failed", id, error: describe(error) });
      }
    },
  };
}

/** Of the ISRCs in the JSON list `?1`, the bop of the first that has one. */
const FIRST_OWNER =
  "bop_by_isrc.bop_id AS bop_id FROM json_each(?1) AS listed JOIN bop_by_isrc ON bop_by_isrc.isrc = listed.value ORDER BY listed.key LIMIT 1";

async function claimIsrcs(db: D1Database, isrcs: readonly string[], id: string): Promise<string> {
  const list = JSON.stringify(isrcs);
  const [, owner] = await db.batch<{ bop_id: string }>([
    db
      .prepare(
        `INSERT INTO bop_by_isrc (isrc, bop_id) SELECT value, COALESCE((SELECT ${FIRST_OWNER}), ?2) FROM json_each(?1) WHERE true ON CONFLICT (isrc) DO NOTHING`,
      )
      .bind(list, id),
    db.prepare(`SELECT ${FIRST_OWNER}`).bind(list),
  ]);
  const bopId = owner?.results[0]?.bop_id;
  if (bopId === undefined) throw new Error("The index holds none of the ISRCs it just claimed");
  return bopId;
}

function trackRows(db: D1Database, id: string, links: readonly MusicAppLink[]): D1PreparedStatement[] {
  return links
    .filter((link) => isRealMatch(link.match) && link.trackId !== null)
    .map((link) =>
      db
        .prepare("INSERT INTO bop_by_track (music_app, track_id, bop_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
        .bind(link.musicApp, link.trackId, id),
    );
}

function pastedLinkRows(db: D1Database, id: string, pastedLinks: readonly string[]): D1PreparedStatement[] {
  return [...new Set(pastedLinks)].map((link) =>
    db
      .prepare(
        "INSERT INTO bop_by_pasted_link (link, bop_id) VALUES (?, ?) ON CONFLICT (link) DO UPDATE SET bop_id = excluded.bop_id",
      )
      .bind(link, id),
  );
}
