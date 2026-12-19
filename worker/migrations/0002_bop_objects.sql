-- Each bop now lives in its own Durable Object (src/bops/bop-object.ts), named by its share ID. D1 keeps
-- only the ways in: what leads from an ISRC, a track or a pasted link to a share ID. Today's bops
-- are deleted, not moved (no real users yet): an old share link now finds no bop.
DROP INDEX provider_link_by_track;
DROP TABLE provider_link;
DROP TABLE recording;

-- One row per ISRC. A paste claims its ISRC here first, so two pastes of one song make one bop.
CREATE TABLE bop_by_isrc (
  isrc   TEXT PRIMARY KEY,
  bop_id TEXT NOT NULL
) WITHOUT ROWID;

-- One row per track a bop has a real link to. A shortcut: a lost row falls back to the ISRC.
CREATE TABLE bop_by_track (
  provider    TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  bop_id      TEXT NOT NULL,
  PRIMARY KEY (provider, provider_id)
) WITHOUT ROWID;

-- One row per normalised pasted link, so pasting it again asks no app. A shortcut, as above.
CREATE TABLE bop_by_pasted_link (
  link   TEXT PRIMARY KEY,
  bop_id TEXT NOT NULL
) WITHOUT ROWID;
