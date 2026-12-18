-- Add an append-only, dual-signature audit trail for creator key rotations.
-- Safe to re-run: table, index and triggers are guarded with IF NOT EXISTS.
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
