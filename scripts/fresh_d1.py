"""Reconstruct a new local database without editing or skipping historical SQL."""
import sqlite3
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations"


def initialize(db):
    if db.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchone():
        raise ValueError("Only an empty database can be initialized")
    for path in sorted(MIGRATIONS.glob("*.sql")):
        sql = path.read_text()
        if path.name == "0015_restore_event_1511_and_post_slug.sql":
            # Parse the historical INSERT with SQLite in its original column vocabulary.
            # Project into the real events table, preserving preexisting rows and the slug UPDATE.
            before, insert = sql.split("INSERT OR IGNORE INTO events (")
            columns = insert.split(")", 1)[0]
            db.executescript(before + "CREATE TEMP TABLE original_1511 (" + columns + ");"
                             + "INSERT INTO original_1511 (" + insert)
            db.executescript("""
              -- The first seed already contains this gathering under an earlier identifier.
              -- Preserve that identifier and every reference to it.
              UPDATE events SET time = (SELECT time_display FROM original_1511)
              WHERE id='holaheart-first-event-2026' AND date=(SELECT date FROM original_1511)
                AND time='';
              INSERT OR IGNORE INTO events
                (id, kind, type, filters_json, date, date_display, time, location, title,
                 summary, highlights_json, seats, image, image_alt, status, sort_order, created_at, updated_at)
              SELECT id, kind, category, filters_json, date, date_display, time_display,
                     location, title, summary, highlights_json, spots_text, image, image_alt,
                     status, sort_order, created_at, updated_at FROM original_1511
              WHERE NOT EXISTS (SELECT 1 FROM events WHERE id='holaheart-first-event-2026'
                AND events.date=original_1511.date);
              DROP TABLE original_1511;
            """)
        else:
            db.executescript(sql)
    if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        raise RuntimeError("Invalid local database")


if __name__ == "__main__":
    conn = sqlite3.connect(":memory:")
    initialize(conn)
    print("All migrations processed", len(list(MIGRATIONS.glob("*.sql"))))
    print(conn.execute("SELECT id,kind,time FROM events WHERE date='2026-11-15'").fetchall())
    print(conn.execute("SELECT slug FROM posts WHERE id='post-holaheart-first-event-2026'").fetchall())
