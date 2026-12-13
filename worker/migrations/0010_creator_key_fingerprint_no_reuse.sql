-- Prevent any previously used creator key fingerprint from being reactivated.
-- The Worker also checks this before rotation; this trigger closes the race between
-- concurrent rotations and enforces the invariant at the database boundary.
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
