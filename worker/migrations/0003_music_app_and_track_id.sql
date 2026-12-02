-- The bop's objects are deleted in the same deploy (wrangler.jsonc, tag v4): every row here would
-- lead to a bop that is gone, so the index starts empty, its track rows under the new names.
DROP TABLE bop_by_isrc;
DROP TABLE bop_by_track;
DROP TABLE bop_by_pasted_link;

-- One row per ISRC. A paste claims its ISRC here first, so two pastes of one song make one bop.
CREATE TABLE bop_by_isrc (
  isrc   TEXT PRIMARY KEY,
  bop_id TEXT NOT NULL
) WITHOUT ROWID;

-- One row per track a bop has a real link to. A shortcut: a lost row falls back to the ISRC.
CREATE TABLE bop_by_track (
  music_app TEXT NOT NULL,
  track_id  TEXT NOT NULL,
  bop_id    TEXT NOT NULL,
  PRIMARY KEY (music_app, track_id)
) WITHOUT ROWID;

-- One row per normalised pasted link, so pasting it again asks no music app. A shortcut, as above.
CREATE TABLE bop_by_pasted_link (
  link   TEXT PRIMARY KEY,
  bop_id TEXT NOT NULL
) WITHOUT ROWID;
