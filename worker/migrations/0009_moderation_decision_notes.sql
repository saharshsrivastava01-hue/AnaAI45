-- One-time migration: add a bounded reason to future moderation audit events.
-- Existing audit rows are preserved and receive the empty-string default.
-- Do not re-run after the moderator_note column exists; inspect PRAGMA table_info first.
ALTER TABLE moderation_events
ADD COLUMN moderator_note TEXT NOT NULL DEFAULT '' CHECK(length(moderator_note) <= 500);
