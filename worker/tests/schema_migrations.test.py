from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
SCHEMA = (ROOT / "schema.sql").read_text(encoding="utf-8")
MIGRATIONS = ROOT / "migrations"


def columns(db, table):
    return {row[1] for row in db.execute(f"PRAGMA table_info({table})")}


def expect_integrity_error(action, message):
    try:
        action()
    except sqlite3.IntegrityError:
        return
    raise AssertionError(message)


def test_fresh_schema():
    db = sqlite3.connect(":memory:")
    db.executescript(SCHEMA)
    assert {"owner_public_key", "owner_fingerprint", "ownership_verified_at", "rejected_handle"} <= columns(db, "creators")
    indexes = {row[1] for row in db.execute("PRAGMA index_list(rate_limits)")}
    assert "idx_rate_limits_window_started" in indexes
    assert {"author_fingerprint", "author_signature"} <= columns(db, "posts")
    assert {"id", "target_type", "target_id", "action", "from_status", "to_status", "actor_type", "moderator_note", "created_at"} <= columns(db, "moderation_events")
    assert {"id", "creator_id", "old_fingerprint", "new_fingerprint", "old_public_key", "new_public_key", "old_signature", "new_signature", "created_at"} <= columns(db, "creator_key_events")
    db.execute("INSERT INTO creators(id,handle,display_name,created_at) VALUES('fresh-creator','freshcreator','Fresh','2026-01-01')")
    db.execute(
        "INSERT INTO creator_key_events(id,creator_id,old_fingerprint,new_fingerprint,old_public_key,new_public_key,old_signature,new_signature,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
        ("fresh-key-event", "fresh-creator", "old", "new", "old-public", "new-public", "old-signature", "new-signature", "2026-01-01T00:00:00Z"),
    )
    expect_integrity_error(
        lambda: db.execute("UPDATE creator_key_events SET new_fingerprint='tampered' WHERE id='fresh-key-event'"),
        "Fresh schema must reject creator-key audit updates",
    )
    expect_integrity_error(
        lambda: db.execute("DELETE FROM creator_key_events WHERE id='fresh-key-event'"),
        "Fresh schema must reject creator-key audit deletes",
    )
    expect_integrity_error(
        lambda: db.execute(
            "INSERT OR REPLACE INTO creator_key_events(id,creator_id,old_fingerprint,new_fingerprint,old_public_key,new_public_key,old_signature,new_signature,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
            ("fresh-key-event", "fresh-creator", "old", "changed", "old-public", "changed-public", "old-signature", "changed-signature", "2026-01-02T00:00:00Z"),
        ),
        "Fresh schema must reject creator-key audit replacement",
    )
    for reused in ("old", "new"):
        expect_integrity_error(
            lambda reused=reused: db.execute(
                "INSERT INTO creator_key_events(id,creator_id,old_fingerprint,new_fingerprint,old_public_key,new_public_key,old_signature,new_signature,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
                ("reuse-" + reused, "fresh-creator", "current", reused, "current-public", "reused-public", "old-signature", "new-signature", "2026-01-02T00:00:00Z"),
            ),
            "Fresh schema must reject reactivation of a historical creator key fingerprint",
        )
    db.execute(
        "INSERT INTO creator_key_events(id,creator_id,old_fingerprint,new_fingerprint,old_public_key,new_public_key,old_signature,new_signature,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
        ("fresh-key-event-2", "fresh-creator", "new", "newer", "new-public", "newer-public", "old-signature", "new-signature", "2026-01-03T00:00:00Z"),
    )
    db.execute(
        "INSERT INTO moderation_events(id,target_type,target_id,action,from_status,to_status,moderator_note,created_at) VALUES(?,?,?,?,?,?,?,?)",
        ("fresh-event", "report", "report-1", "reviewed", "pending", "reviewed", "Reviewed evidence", "2026-01-01T00:00:00Z"),
    )
    assert db.execute("SELECT moderator_note FROM moderation_events WHERE id='fresh-event'").fetchone()[0] == "Reviewed evidence"
    expect_integrity_error(
        lambda: db.execute(
            "INSERT INTO moderation_events(id,target_type,target_id,action,from_status,to_status,moderator_note,created_at) VALUES(?,?,?,?,?,?,?,?)",
            ("oversized-note", "report", "report-1", "dismissed", "pending", "dismissed", "x" * 501, "2026-01-01T00:00:01Z"),
        ),
        "Fresh schema must reject moderation notes longer than 500 characters",
    )
    expect_integrity_error(
        lambda: db.execute("UPDATE moderation_events SET action='changed' WHERE id='fresh-event'"),
        "Fresh schema must reject audit updates",
    )
    expect_integrity_error(
        lambda: db.execute("DELETE FROM moderation_events WHERE id='fresh-event'"),
        "Fresh schema must reject audit deletes",
    )
    replacement_values = ("fresh-event", "report", "report-1", "tampered", "pending", "dismissed", "2026-01-02T00:00:00Z")
    expect_integrity_error(
        lambda: db.execute(
            "INSERT OR REPLACE INTO moderation_events(id,target_type,target_id,action,from_status,to_status,created_at) VALUES(?,?,?,?,?,?,?)",
            replacement_values,
        ),
        "Fresh schema must reject INSERT OR REPLACE of an existing audit ID",
    )
    expect_integrity_error(
        lambda: db.execute(
            "INSERT INTO moderation_events(id,target_type,target_id,action,from_status,to_status,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET action=excluded.action",
            replacement_values,
        ),
        "Fresh schema must reject UPSERT replacement of an existing audit ID",
    )
    assert db.execute("SELECT action FROM moderation_events WHERE id='fresh-event'").fetchone()[0] == "reviewed"
    db.close()


def test_existing_database_migrations():
    db = sqlite3.connect(":memory:")
    db.execute("PRAGMA foreign_keys=ON")
    db.executescript("""
        CREATE TABLE creators (
            id TEXT PRIMARY KEY,
            handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
            display_name TEXT NOT NULL,
            bio TEXT NOT NULL DEFAULT '',
            website TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending'
        );
        CREATE TABLE posts (
            id TEXT PRIMARY KEY,
            creator_id TEXT NOT NULL,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            category TEXT NOT NULL,
            created_at TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            FOREIGN KEY (creator_id) REFERENCES creators(id)
        );
        CREATE TABLE rate_limits (
            bucket TEXT PRIMARY KEY,
            hits INTEGER NOT NULL,
            window_started INTEGER NOT NULL
        );
        CREATE TABLE abuse_reports (
            id TEXT PRIMARY KEY,
            label TEXT NOT NULL,
            reason TEXT NOT NULL,
            details TEXT,
            created_at TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending'
        );
        INSERT INTO creators(id,handle,display_name,created_at) VALUES('legacy-creator','legacyname','Legacy','2026-01-01');
        INSERT INTO creators(id,handle,display_name,created_at,status) VALUES('rejected-creator','releasedhandle','Rejected','2026-01-02','rejected');
        INSERT INTO posts(id,creator_id,title,body,category,created_at) VALUES('legacy-post','legacy-creator','Old post','Body','General','2026-01-01');
        INSERT INTO abuse_reports(id,label,reason,created_at) VALUES('report-atomic','legacyname','Spam','2026-01-01');
    """)
    db.executescript((MIGRATIONS / "0002_creator_key_ownership.sql").read_text(encoding="utf-8"))
    db.executescript((MIGRATIONS / "0003_moderation_audit_log.sql").read_text(encoding="utf-8"))
    migration_4 = (MIGRATIONS / "0004_moderation_audit_immutability.sql").read_text(encoding="utf-8")
    migration_5 = (MIGRATIONS / "0005_rate_limit_retention_index.sql").read_text(encoding="utf-8")
    migration_6 = (MIGRATIONS / "0006_moderation_audit_no_replace.sql").read_text(encoding="utf-8")
    db.executescript(migration_4)
    db.executescript(migration_5)
    db.executescript(migration_6)
    migration_7 = (MIGRATIONS / "0007_rejected_creator_handle_release.sql").read_text(encoding="utf-8")
    db.executescript(migration_7)
    migration_8 = (MIGRATIONS / "0008_creator_key_rotation_audit.sql").read_text(encoding="utf-8")
    db.executescript(migration_8)
    # Simulate an audit row written before migration 0009; its new note defaults to empty.
    db.execute(
        "INSERT INTO moderation_events(id,target_type,target_id,action,from_status,to_status,created_at) VALUES(?,?,?,?,?,?,?)",
        ("pre-note-event", "report", "report-atomic", "reviewed", "pending", "reviewed", "2026-01-01T00:00:00Z"),
    )
    migration_9 = (MIGRATIONS / "0009_moderation_decision_notes.sql").read_text(encoding="utf-8")
    db.executescript(migration_9)
    assert {"moderator_note"} <= columns(db, "moderation_events")
    assert db.execute("SELECT moderator_note FROM moderation_events WHERE id='pre-note-event'").fetchone()[0] == ""
    indexes = {row[1] for row in db.execute("PRAGMA index_list(rate_limits)")}
    assert "idx_rate_limits_window_started" in indexes
    plan = db.execute(
        "EXPLAIN QUERY PLAN SELECT bucket FROM rate_limits WHERE window_started < ? ORDER BY window_started ASC LIMIT ?",
        (0, 10),
    ).fetchall()
    assert any("idx_rate_limits_window_started" in str(row) for row in plan)

    assert {"owner_public_key", "owner_fingerprint", "ownership_verified_at"} <= columns(db, "creators")
    assert {"author_fingerprint", "author_signature"} <= columns(db, "posts")
    assert {"id", "creator_id", "old_fingerprint", "new_fingerprint", "old_public_key", "new_public_key", "old_signature", "new_signature", "created_at"} <= columns(db, "creator_key_events")
    db.execute(
        "INSERT INTO creator_key_events(id,creator_id,old_fingerprint,new_fingerprint,old_public_key,new_public_key,old_signature,new_signature,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
        ("migrated-key-event", "legacy-creator", "old", "new", "old-public", "new-public", "old-signature", "new-signature", "2026-01-01T00:00:00Z"),
    )
    expect_integrity_error(
        lambda: db.execute("UPDATE creator_key_events SET new_fingerprint='tampered' WHERE id='migrated-key-event'"),
        "Migrated database must reject creator-key audit updates",
    )
    expect_integrity_error(
        lambda: db.execute("DELETE FROM creator_key_events WHERE id='migrated-key-event'"),
        "Migrated database must reject creator-key audit deletes",
    )
    expect_integrity_error(
        lambda: db.execute(
            "INSERT OR REPLACE INTO creator_key_events(id,creator_id,old_fingerprint,new_fingerprint,old_public_key,new_public_key,old_signature,new_signature,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
            ("migrated-key-event", "legacy-creator", "old", "changed", "old-public", "changed-public", "old-signature", "changed-signature", "2026-01-02T00:00:00Z"),
        ),
        "Migrated database must reject creator-key audit replacement",
    )
    db.executescript(migration_8)
    migration_10 = (MIGRATIONS / "0010_creator_key_fingerprint_no_reuse.sql").read_text(encoding="utf-8")
    db.executescript(migration_10)
    assert db.execute("SELECT status FROM creators WHERE id='legacy-creator'").fetchone()[0] == "pending"
    for reused in ("old", "new"):
        expect_integrity_error(
            lambda reused=reused: db.execute(
                "INSERT INTO creator_key_events(id,creator_id,old_fingerprint,new_fingerprint,old_public_key,new_public_key,old_signature,new_signature,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
                ("migration-reuse-" + reused, "legacy-creator", "current", reused, "current-public", "reused-public", "old-signature", "new-signature", "2026-01-03T00:00:00Z"),
            ),
            "Migrated database must reject reactivation of a historical creator key fingerprint",
        )
    db.execute(
        "INSERT INTO creator_key_events(id,creator_id,old_fingerprint,new_fingerprint,old_public_key,new_public_key,old_signature,new_signature,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
        ("migration-key-event-2", "legacy-creator", "new", "newer", "new-public", "newer-public", "old-signature", "new-signature", "2026-01-03T00:00:00Z"),
    )
    assert db.execute("SELECT status FROM posts WHERE id='legacy-post'").fetchone()[0] == "pending"
    assert db.execute("SELECT owner_fingerprint FROM creators WHERE id='legacy-creator'").fetchone()[0] is None
    rejected = db.execute("SELECT handle,rejected_handle,status FROM creators WHERE id='rejected-creator'").fetchone()
    assert rejected == ("rejected-rejected-creator", "releasedhandle", "rejected")
    db.execute("INSERT INTO creators(id,handle,display_name,created_at) VALUES('new-owner','releasedhandle','New owner','2026-01-03')")
    assert db.execute("SELECT COUNT(*) FROM creators WHERE handle='releasedhandle'").fetchone()[0] == 1

    # Migrations 0003/0004 are deliberately safe to retry after an interrupted setup.
    db.executescript((MIGRATIONS / "0003_moderation_audit_log.sql").read_text(encoding="utf-8"))
    db.executescript(migration_4)
    db.executescript(migration_5)
    db.executescript(migration_6)

    db.execute(
        "INSERT INTO moderation_events(id,target_type,target_id,action,from_status,to_status,created_at) VALUES(?,?,?,?,?,?,?)",
        ("migration-event", "report", "report-atomic", "reviewed", "pending", "reviewed", "2026-01-01T00:00:00Z"),
    )
    expect_integrity_error(
        lambda: db.execute("UPDATE moderation_events SET action='changed' WHERE id='migration-event'"),
        "Migrated database must reject audit updates",
    )
    expect_integrity_error(
        lambda: db.execute("DELETE FROM moderation_events WHERE id='migration-event'"),
        "Migrated database must reject audit deletes",
    )
    replacement_values = ("migration-event", "report", "report-atomic", "tampered", "pending", "dismissed", "2026-01-02T00:00:00Z")
    expect_integrity_error(
        lambda: db.execute(
            "INSERT OR REPLACE INTO moderation_events(id,target_type,target_id,action,from_status,to_status,created_at) VALUES(?,?,?,?,?,?,?)",
            replacement_values,
        ),
        "Migrated database must reject INSERT OR REPLACE of an existing audit ID",
    )
    expect_integrity_error(
        lambda: db.execute(
            "INSERT INTO moderation_events(id,target_type,target_id,action,from_status,to_status,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET action=excluded.action",
            replacement_values,
        ),
        "Migrated database must reject UPSERT replacement of an existing audit ID",
    )
    assert db.execute("SELECT action FROM moderation_events WHERE id='migration-event'").fetchone()[0] == "reviewed"
    assert db.execute("SELECT moderator_note FROM moderation_events WHERE id='migration-event'").fetchone()[0] == ""
    expect_integrity_error(
        lambda: db.execute(
            "INSERT INTO moderation_events(id,target_type,target_id,action,from_status,to_status,moderator_note,created_at) VALUES(?,?,?,?,?,?,?,?)",
            ("migrated-oversized-note", "report", "report-atomic", "dismissed", "pending", "dismissed", "x" * 501, "2026-01-01T00:00:02Z"),
        ),
        "Migrated database must reject moderation notes longer than 500 characters",
    )

    # Exercise the same audit-then-status transaction pattern used by the Worker.
    db.commit()
    db.executescript("""
        CREATE TRIGGER fail_report_update
        BEFORE UPDATE ON abuse_reports
        BEGIN
            SELECT RAISE(ABORT, 'simulated status-write failure');
        END;
    """)
    db.commit()
    try:
        db.execute("BEGIN")
        db.execute(
            """
            INSERT INTO moderation_events(id,target_type,target_id,action,from_status,to_status,created_at)
            SELECT ?, 'report', id, 'reviewed', 'pending', 'reviewed', ?
            FROM abuse_reports WHERE id=? AND status='pending'
            """,
            ("event-atomic", "2026-01-01T00:00:01Z", "report-atomic"),
        )
        db.execute("UPDATE abuse_reports SET status='reviewed' WHERE id='report-atomic' AND status='pending'")
        db.commit()
        raise AssertionError("Simulated status-write failure should abort the transaction")
    except sqlite3.IntegrityError:
        db.rollback()

    assert db.execute("SELECT status FROM abuse_reports WHERE id='report-atomic'").fetchone()[0] == "pending"
    assert db.execute("SELECT COUNT(*) FROM moderation_events WHERE id='event-atomic'").fetchone()[0] == 0

    # Exercise the creator-key audit + owner-key update as one rollback-safe transaction.
    db.execute(
        "UPDATE creators SET owner_public_key='old-public',owner_fingerprint='old-fp',ownership_verified_at='2026-01-01' WHERE id='legacy-creator'"
    )
    db.commit()
    db.executescript("""
        CREATE TRIGGER fail_creator_key_update
        BEFORE UPDATE OF owner_public_key ON creators
        WHEN NEW.owner_public_key='new-public'
        BEGIN
            SELECT RAISE(ABORT, 'simulated creator-key update failure');
        END;
    """)
    db.commit()
    try:
        db.execute("BEGIN")
        db.execute(
            """
            INSERT INTO creator_key_events(id,creator_id,old_fingerprint,new_fingerprint,old_public_key,new_public_key,old_signature,new_signature,created_at)
            SELECT ?,id,owner_fingerprint,?,owner_public_key,?,?,?,?
            FROM creators
            WHERE id=? AND status IN ('pending','approved')
              AND owner_fingerprint=? AND owner_public_key=?
            """,
            ("rotation-atomic", "new-fp", "new-public", "old-signature", "new-signature",
             "2026-01-01T00:00:02Z", "legacy-creator", "old-fp", "old-public"),
        )
        db.execute(
            "UPDATE creators SET owner_public_key='new-public',owner_fingerprint='new-fp',ownership_verified_at='2026-01-01T00:00:02Z' WHERE id='legacy-creator' AND owner_fingerprint='old-fp' AND owner_public_key='old-public'"
        )
        db.commit()
        raise AssertionError("Simulated creator-key update failure should abort the transaction")
    except sqlite3.IntegrityError:
        db.rollback()
    assert db.execute("SELECT owner_fingerprint FROM creators WHERE id='legacy-creator'").fetchone()[0] == "old-fp"
    assert db.execute("SELECT COUNT(*) FROM creator_key_events WHERE id='rotation-atomic'").fetchone()[0] == 0
    db.close()


if __name__ == "__main__":
    test_fresh_schema()
    test_existing_database_migrations()
    print("SQLite schema, migrations, moderation and creator-key audit checks passed.")
