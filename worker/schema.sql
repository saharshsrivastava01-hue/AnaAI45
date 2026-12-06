PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS identities (
  label TEXT PRIMARY KEY COLLATE NOCASE,
  namespace TEXT NOT NULL CHECK(namespace = 'ultra'),
  record_json TEXT NOT NULL,
  fingerprint TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_identities_created_at ON identities(created_at DESC);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  window_started INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_window_started
  ON rate_limits(window_started);

CREATE TABLE IF NOT EXISTS abuse_reports (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
);

-- Names are globally unique in this D1 database. No private keys are stored here.


-- Community publishing: submissions are hidden until an operator approves them.
CREATE TABLE IF NOT EXISTS creators (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  rejected_handle TEXT,
  owner_public_key TEXT,
  owner_fingerprint TEXT,
  ownership_verified_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_creators_owner_fingerprint
  ON creators(owner_fingerprint) WHERE owner_fingerprint IS NOT NULL;

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  author_fingerprint TEXT,
  author_signature TEXT,
  FOREIGN KEY (creator_id) REFERENCES creators(id)
);
CREATE INDEX IF NOT EXISTS idx_posts_public ON posts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_creators_public ON creators(status, created_at DESC);


-- Append-only operator moderation history. The actor label deliberately reflects
-- the current shared-token model; it does not claim individual operator identity.
CREATE TABLE IF NOT EXISTS moderation_events (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK(target_type IN ('report','creator','post')),
  target_id TEXT NOT NULL,
  action TEXT NOT NULL,
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  actor_type TEXT NOT NULL DEFAULT 'shared-admin-token',
  moderator_note TEXT NOT NULL DEFAULT '' CHECK(length(moderator_note) <= 500),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_moderation_events_created
  ON moderation_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_events_target
  ON moderation_events(target_type, target_id, created_at DESC);

-- Prevent ordinary application SQL from rewriting or deleting moderation history.
-- A database administrator can still alter/drop these triggers; this is not tamper-proof storage.
CREATE TRIGGER IF NOT EXISTS moderation_events_no_update
BEFORE UPDATE ON moderation_events
BEGIN
  SELECT RAISE(ABORT, 'moderation_events is append-only');
END;

CREATE TRIGGER IF NOT EXISTS moderation_events_no_delete
BEFORE DELETE ON moderation_events
BEGIN
  SELECT RAISE(ABORT, 'moderation_events is append-only');
END;

-- Block INSERT OR REPLACE / UPSERT-style attempts from replacing an existing audit ID.
-- SQLite's REPLACE conflict algorithm may bypass DELETE triggers when recursive_triggers
-- is disabled, so reject duplicate IDs before conflict resolution occurs.
CREATE TRIGGER IF NOT EXISTS moderation_events_no_replace
BEFORE INSERT ON moderation_events
WHEN EXISTS (SELECT 1 FROM moderation_events WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'moderation_events is append-only');
END;

 
-- Dual-proof creator key rotation history. Public keys and signatures are retained so
-- each rotation can be independently verified; no private key material is stored.
CREATE TABLE IF NOT EXISTS creator_key_events (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL,
  old_fingerprint TEXT NOT NULL,
  new_fingerprint TEXT NOT NULL,
  old_public_key TEXT NOT NULL,
  new_public_key TEXT NOT NULL,
  old_signature TEXT NOT NULL,
  new_signature TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (creator_id) REFERENCES creators(id)
);
CREATE INDEX IF NOT EXISTS idx_creator_key_events_creator
  ON creator_key_events(creator_id, created_at DESC);

CREATE TRIGGER IF NOT EXISTS creator_key_events_no_update
BEFORE UPDATE ON creator_key_events
BEGIN
  SELECT RAISE(ABORT, 'creator_key_events is append-only');
END;

CREATE TRIGGER IF NOT EXISTS creator_key_events_no_delete
BEFORE DELETE ON creator_key_events
BEGIN
  SELECT RAISE(ABORT, 'creator_key_events is append-only');
END;

CREATE TRIGGER IF NOT EXISTS creator_key_events_no_replace
BEFORE INSERT ON creator_key_events
WHEN EXISTS (SELECT 1 FROM creator_key_events WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'creator_key_events is append-only');
END;

-- Database-level guard against reactivating any key fingerprint found in rotation history.
-- This closes the race left by an application-level preflight SELECT during concurrent rotations.
CREATE TRIGGER IF NOT EXISTS creator_key_events_no_reused_new_fingerprint
BEFORE INSERT ON creator_key_events
WHEN NEW.old_fingerprint = NEW.new_fingerprint
  OR EXISTS (
    SELECT 1 FROM creator_key_events
    WHERE old_fingerprint = NEW.new_fingerprint
       OR new_fingerprint = NEW.new_fingerprint
  )
BEGIN
  SELECT RAISE(ABORT, 'creator signing key fingerprint has already been used');
END;
