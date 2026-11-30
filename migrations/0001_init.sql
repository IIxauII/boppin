-- One row per recording. `id` is the share ID used in /s/<id>.
CREATE TABLE recording (
  id          TEXT PRIMARY KEY,   -- 8 chars base62
  isrc        TEXT UNIQUE,        -- null if never found
  title       TEXT NOT NULL,
  artist      TEXT NOT NULL,
  album       TEXT,
  duration_ms INTEGER,
  artwork_url TEXT,
  created_at  INTEGER NOT NULL,   -- unix ms
  checked_at  INTEGER NOT NULL    -- unix ms, last time the provider links were looked up
);

-- One row per recording and service.
CREATE TABLE provider_link (
  recording_id TEXT NOT NULL REFERENCES recording(id) ON DELETE CASCADE,
  provider     TEXT NOT NULL,     -- 'spotify' | 'apple' | 'deezer' | 'youtube' | 'amazon' | 'soundcloud' | 'tidal'
  provider_id  TEXT,              -- the service's track ID, null for a search link
  url          TEXT NOT NULL,
  match        TEXT NOT NULL CHECK (match IN ('source', 'isrc', 'fuzzy', 'search')),
  PRIMARY KEY (recording_id, provider)
);

-- Finds the recording when a link to an already-known track is pasted.
CREATE INDEX provider_link_by_track ON provider_link (provider, provider_id);
