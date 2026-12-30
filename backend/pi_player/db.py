"""SQLite persistence: tracks cache, favorites, tags, playlists, schedules, play history, key/value state."""
from __future__ import annotations

import json
import sqlite3
import threading
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT '', channel TEXT NOT NULL DEFAULT '',
    duration REAL, thumbnail TEXT
);
CREATE TABLE IF NOT EXISTS favorites (
    track_id TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
    saved_position REAL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    position REAL NOT NULL, end_position REAL, description TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS playlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS playlist_items (
    playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
    pos INTEGER NOT NULL,
    track_id TEXT NOT NULL REFERENCES tracks(id),
    start_position REAL, end_position REAL,
    PRIMARY KEY (playlist_id, pos)
);
CREATE TABLE IF NOT EXISTS schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1, time TEXT NOT NULL, days TEXT NOT NULL,
    duration_min INTEGER NOT NULL, destination_id TEXT, items TEXT NOT NULL, volume INTEGER
);
CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    track_id TEXT NOT NULL UNIQUE REFERENCES tracks(id) ON DELETE CASCADE,
    played_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"""

TRACK_COLS = ("id", "title", "channel", "duration", "thumbnail")
HISTORY_LIMIT = 20  # recently played tracks kept (each track once)


class Database:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA foreign_keys = ON")
        self.conn.executescript(SCHEMA)
        # Older databases predate clips: add the column if the tags table lacks it.
        if "end_position" not in {r["name"] for r in self.conn.execute("PRAGMA table_info(tags)")}:
            self.conn.execute("ALTER TABLE tags ADD COLUMN end_position REAL")
            self.conn.commit()
        # ...and schedules can set a target volume.
        if "volume" not in {r["name"] for r in self.conn.execute("PRAGMA table_info(schedules)")}:
            self.conn.execute("ALTER TABLE schedules ADD COLUMN volume INTEGER")
            self.conn.commit()
        # ...and playlist entries can carry a clip range too.
        item_cols = {r["name"] for r in self.conn.execute("PRAGMA table_info(playlist_items)")}
        for col in ("start_position", "end_position"):
            if col not in item_cols:
                self.conn.execute(f"ALTER TABLE playlist_items ADD COLUMN {col} REAL")
        self.conn.commit()
        self.lock = threading.RLock()

    def _all(self, sql: str, args: tuple = ()) -> list[dict]:
        with self.lock:
            return [dict(r) for r in self.conn.execute(sql, args).fetchall()]

    def _one(self, sql: str, args: tuple = ()) -> dict | None:
        rows = self._all(sql, args)
        return rows[0] if rows else None

    def _exec(self, sql: str, args: tuple = ()) -> sqlite3.Cursor:
        with self.lock:
            cur = self.conn.execute(sql, args)
            self.conn.commit()
            return cur

    # ---- kv -----------------------------------------------------------------------------
    def kv_get(self, key: str, default=None):
        row = self._one("SELECT value FROM kv WHERE key = ?", (key,))
        return json.loads(row["value"]) if row else default

    def kv_set(self, key: str, value) -> None:
        self._exec("INSERT INTO kv(key, value) VALUES(?, ?) "
                   "ON CONFLICT(key) DO UPDATE SET value = excluded.value", (key, json.dumps(value)))

    # ---- tracks -------------------------------------------------------------------------
    def upsert_track(self, t: dict) -> None:
        self._exec(
            "INSERT INTO tracks(id, title, channel, duration, thumbnail) VALUES(?,?,?,?,?) "
            "ON CONFLICT(id) DO UPDATE SET "
            "title = CASE WHEN excluded.title != '' THEN excluded.title ELSE title END, "
            "channel = CASE WHEN excluded.channel != '' THEN excluded.channel ELSE channel END, "
            "duration = COALESCE(excluded.duration, duration), "
            "thumbnail = COALESCE(excluded.thumbnail, thumbnail)",
            (t["id"], t.get("title") or "", t.get("channel") or "", t.get("duration"), t.get("thumbnail")),
        )

    def get_track(self, track_id: str) -> dict | None:
        return self._one("SELECT * FROM tracks WHERE id = ?", (track_id,))

    def delete_track(self, track_id: str) -> None:
        """Forget a track everywhere (favorites, tags and history go with it through their foreign keys)."""
        with self.lock:
            self.conn.execute("DELETE FROM playlist_items WHERE track_id = ?", (track_id,))
            self.conn.execute("DELETE FROM tracks WHERE id = ?", (track_id,))
            self.conn.commit()

    # ---- favorites ----------------------------------------------------------------------
    def list_favorites(self) -> list[dict]:
        return self._all(
            "SELECT t.*, f.saved_position FROM favorites f JOIN tracks t ON t.id = f.track_id "
            "ORDER BY f.created_at DESC, t.title"
        )

    def is_favorite(self, track_id: str) -> bool:
        return self._one("SELECT 1 AS x FROM favorites WHERE track_id = ?", (track_id,)) is not None

    def add_favorite(self, track: dict, position: float | None = None) -> None:
        self.upsert_track(track)
        self._exec(
            "INSERT INTO favorites(track_id, saved_position) VALUES(?, ?) "
            "ON CONFLICT(track_id) DO UPDATE SET saved_position = COALESCE(excluded.saved_position, saved_position)",
            (track["id"], position),
        )

    def remove_favorite(self, track_id: str) -> None:
        self._exec("DELETE FROM favorites WHERE track_id = ?", (track_id,))

    def set_favorite_position(self, track_id: str, position: float | None) -> None:
        self._exec("UPDATE favorites SET saved_position = ? WHERE track_id = ?", (position, track_id))

    # ---- history -----------------------------------------------------------------------
    def add_history(self, track_id: str) -> None:
        """Record that a track started playing. Each track appears once: playing it again moves it to the top."""
        with self.lock:
            self.conn.execute("DELETE FROM history WHERE track_id = ?", (track_id,))
            self.conn.execute("INSERT INTO history(track_id) VALUES(?)", (track_id,))
            self.conn.execute(
                "DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY id DESC LIMIT ?)", (HISTORY_LIMIT,)
            )
            self.conn.commit()

    def list_history(self, limit: int = HISTORY_LIMIT) -> list[dict]:
        return self._all(
            "SELECT t.*, h.played_at FROM history h JOIN tracks t ON t.id = h.track_id ORDER BY h.id DESC LIMIT ?",
            (limit,),
        )

    def clear_history(self) -> None:
        self._exec("DELETE FROM history")

    # ---- tags ---------------------------------------------------------------------------
    def list_tags(self, track_id: str) -> list[dict]:
        return self._all("SELECT * FROM tags WHERE track_id = ? ORDER BY position", (track_id,))

    def add_tag(self, track_id: str, position: float, description: str, end_position: float | None = None) -> dict:
        cur = self._exec("INSERT INTO tags(track_id, position, end_position, description) VALUES(?,?,?,?)",
                         (track_id, position, end_position, description))
        return self._one("SELECT * FROM tags WHERE id = ?", (cur.lastrowid,))

    def list_clips(self) -> list[dict]:
        """Tags that have an end time, with their track's metadata (the track id is `id`)."""
        return self._all(
            "SELECT g.id AS tag_id, g.position AS start, g.end_position AS end, g.description, t.* "
            "FROM tags g JOIN tracks t ON t.id = g.track_id WHERE g.end_position IS NOT NULL "
            "ORDER BY t.title, g.position")

    def delete_tag(self, tag_id: int) -> bool:
        return self._exec("DELETE FROM tags WHERE id = ?", (tag_id,)).rowcount > 0

    # ---- playlists ----------------------------------------------------------------------
    def list_playlists(self) -> list[dict]:
        return self._all(
            "SELECT p.id, p.name, COUNT(i.pos) AS track_count FROM playlists p "
            "LEFT JOIN playlist_items i ON i.playlist_id = p.id GROUP BY p.id ORDER BY p.created_at, p.id"
        )

    def get_playlist(self, playlist_id: int) -> dict | None:
        p = self._one("SELECT id, name FROM playlists WHERE id = ?", (playlist_id,))
        if not p:
            return None
        p["tracks"] = self._all(
            "SELECT t.*, i.start_position AS \"start\", i.end_position AS \"end\" FROM playlist_items i JOIN tracks t ON t.id = i.track_id "
            "WHERE i.playlist_id = ? ORDER BY i.pos", (playlist_id,))
        return p

    def create_playlist(self, name: str, tracks: list[dict]) -> dict:
        cur = self._exec("INSERT INTO playlists(name) VALUES(?)", (name,))
        self.set_playlist_tracks(cur.lastrowid, tracks)
        return self.get_playlist(cur.lastrowid)

    def rename_playlist(self, playlist_id: int, name: str) -> bool:
        return self._exec("UPDATE playlists SET name = ? WHERE id = ?", (name, playlist_id)).rowcount > 0

    def delete_playlist(self, playlist_id: int) -> bool:
        return self._exec("DELETE FROM playlists WHERE id = ?", (playlist_id,)).rowcount > 0

    def set_playlist_tracks(self, playlist_id: int, tracks: list[dict]) -> None:
        """Replace the whole ordered list (covers add / remove / reorder)."""
        for t in tracks:
            self.upsert_track(t)
        with self.lock:
            self.conn.execute("DELETE FROM playlist_items WHERE playlist_id = ?", (playlist_id,))
            self.conn.executemany(
                "INSERT INTO playlist_items(playlist_id, pos, track_id, start_position, end_position) VALUES(?,?,?,?,?)",
                [(playlist_id, i, t["id"], t.get("start"), t.get("end")) for i, t in enumerate(tracks)],
            )
            self.conn.commit()

    def append_to_playlist(self, playlist_id: int, track: dict) -> None:
        self.upsert_track(track)
        self._exec(
            "INSERT INTO playlist_items(playlist_id, pos, track_id, start_position, end_position) VALUES(?, "
            "(SELECT COALESCE(MAX(pos) + 1, 0) FROM playlist_items WHERE playlist_id = ?), ?, ?, ?)",
            (playlist_id, playlist_id, track["id"], track.get("start"), track.get("end")),
        )

    # ---- schedules ----------------------------------------------------------------------
    @staticmethod
    def _sched(row: dict | None) -> dict | None:
        if row:
            row["enabled"] = bool(row["enabled"])
            row["days"] = json.loads(row["days"])
            row["items"] = json.loads(row["items"])
        return row

    def list_schedules(self) -> list[dict]:
        return [self._sched(r) for r in self._all("SELECT * FROM schedules ORDER BY time, id")]

    def get_schedule(self, schedule_id: int) -> dict | None:
        return self._sched(self._one("SELECT * FROM schedules WHERE id = ?", (schedule_id,)))

    def save_schedule(self, s: dict, schedule_id: int | None = None) -> dict:
        vals = (s["name"], int(s["enabled"]), s["time"], json.dumps(sorted(set(s["days"]))),
                s["duration_min"], s.get("destination_id"), json.dumps(s["items"]), s.get("volume"))
        if schedule_id is None:
            cur = self._exec(
                "INSERT INTO schedules(name, enabled, time, days, duration_min, destination_id, items, volume) "
                "VALUES(?,?,?,?,?,?,?,?)", vals)
            schedule_id = cur.lastrowid
        else:
            self._exec(
                "UPDATE schedules SET name=?, enabled=?, time=?, days=?, duration_min=?, "
                "destination_id=?, items=?, volume=? WHERE id=?", vals + (schedule_id,))
        return self.get_schedule(schedule_id)

    def delete_schedule(self, schedule_id: int) -> bool:
        return self._exec("DELETE FROM schedules WHERE id = ?", (schedule_id,)).rowcount > 0
