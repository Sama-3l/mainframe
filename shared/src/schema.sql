CREATE TABLE IF NOT EXISTS server_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS devices (
  id           TEXT    PRIMARY KEY,     -- random id, the lookup half of the device token
  name         TEXT    NOT NULL,
  platform     TEXT,
  token_hash   TEXT    NOT NULL,        -- SHA-256 of the secret half
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER,
  revoked_at   INTEGER                  -- NULL = active
);

CREATE TABLE IF NOT EXISTS tokens(
  id INTEGER PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  used_at    INTEGER,                   -- NULL = still usable
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pairing_tokens_expires ON tokens (expires_at);

CREATE TABLE IF NOT EXISTS upload_sessions(
  id            TEXT  PRIMARY KEY,
  owner_id      TEXT NOT NULL REFERENCES devices(id),

  filename      TEXT  NOT NULL,
  size          BIGINT NOT NULL CHECK (size > 0),
  mime_type     TEXT  NOT NULL,
  sha256        TEXT CHECK (sha256 IS NULL OR (length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*')),
  device_model  TEXT,
  device_os     TEXT,
  captured_at   TEXT,

  width             INTEGER NOT NULL,
  height            INTEGER NOT NULL,

  -- media_id      TEXT REFERENCES media_items(id) ON DELETE SET NULL,

  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','assembling','completed','aborted','expired','failed')),
  chunk_size    INTEGER NOT NULL CHECK (chunk_size > 0),
  chunk_count   INTEGER NOT NULL CHECK (chunk_count > 0),

  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_activity_at  TEXT NOT NULL,
  expires_at        TEXT NOT NULL,
  completed_at      TEXT
);

CREATE INDEX IF NOT EXISTS id_ownerid_upload_sessions_idx ON upload_sessions (id, owner_id);

CREATE INDEX IF NOT EXISTS upload_sessions_sha ON upload_sessions (sha256);

CREATE TABLE IF NOT EXISTS media_items(
  id                TEXT PRIMARY KEY,
  owner_id          TEXT NOT NULL REFERENCES devices(id),
  session_id        TEXT NOT NULL REFERENCES upload_sessions(id),
  type              TEXT NOT NULL CHECK (type IN ('photo', 'video')),
  original_filename TEXT NOT NULL, 

  mime_type         TEXT NOT NULL,                          -- verified by sniffing
  size_bytes        INTEGER NOT NULL,
  sha256            TEXT CHECK (length(sha256) = 64),
  relative_path     TEXT NOT NULL UNIQUE,                   -- e.g. originals/3f/a9/<id>

  captured_at       TEXT CHECK (captured_at GLOB '????-??-??T*'),                                   -- EXIF/gallery date, may be unknown
  sort_at           TEXT NOT NULL,                          -- captured_at, else uploaded_at (timeline key)
  uploaded_at       TEXT NOT NULL CHECK (uploaded_at GLOB '????-??-??T*'),
  modified_at       TEXT NOT NULL CHECK (modified_at GLOB '????-??-??T*'),

  width             INTEGER NOT NULL,
  height            INTEGER NOT NULL,

  device_model      TEXT,
  device_os         TEXT,

  status            TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing','ready','failed')),
  error             TEXT,
  deleted_at        TEXT   
);

CREATE TABLE IF NOT EXISTS media_date_items(
  id                TEXT PRIMARY KEY,
  uploaded_at_date  TEXT NOT NULL UNIQUE CHECK (uploaded_at_date GLOB '????-??-??'),
  count             INTEGER NOT NULL CHECK (count >= 0)
);

-- GET MEDIA TIMESTAMP FOR ALL MEDIA BY THIS USER

CREATE INDEX IF NOT EXISTS idx_media_created_date
ON media_items(date(sort_at), sort_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS ix_media_pending
  ON media_items (uploaded_at) WHERE status = 'processing';

CREATE INDEX IF NOT EXISTS ix_media_owner_timeline
  ON media_items (owner_id, sort_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_media_owner_sha ON media_items (owner_id, sha256) WHERE deleted_at IS NULL;