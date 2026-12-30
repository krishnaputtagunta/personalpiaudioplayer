"""Audio files sent from a phone (an iPhone Shortcut in the share sheet): saved to a temp folder, played, and deleted
once they are config.FILE_DAYS old.

The folder is the source of truth: a file is `<track id>.<ext>`, its age is its mtime, and its title and duration are
an ordinary row in `tracks`. That is what lets the queue, history, tags and favorites work on it like any other track.
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
import secrets
import shutil
import time
from datetime import datetime
from pathlib import Path
from typing import AsyncIterator

from . import config
from .db import Database
from .errors import BadRequest, NotFound

log = logging.getLogger(__name__)

PREFIX = "file_"
CLEANUP_INTERVAL = 3600
MIN_FREE = 1024 ** 3  # refuse uploads that would leave the Pi with less than this

# ffprobe format -> extension we save as. This is also the allow-list: playlist formats (m3u8, concat, ...) are left
# out on purpose, because they can point the player at other files and addresses.
FORMATS = {"mp3": "mp3", "mov": "m4a", "ogg": "ogg", "aac": "aac", "wav": "wav", "flac": "flac",
           "matroska": "webm", "amr": "amr", "caf": "caf", "aiff": "aiff"}


def is_file(track_id: str) -> bool:
    return track_id.startswith(PREFIX)


def _clean(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[\x00-\x1f_]+", " ", text)).strip()[:200]


class Files:
    def __init__(self, db: Database, folder: Path):
        self.db, self.folder = db, folder

    def path(self, track_id: str) -> Path:
        for p in self.folder.glob(f"{PREFIX}*"):
            if p.stem == track_id and p.suffix != ".part":
                return p
        raise NotFound("no such file any more: it was deleted")

    def list(self) -> list[dict]:
        """Files on the Pi, newest first, with when each arrived and when it will be deleted (unix seconds)."""
        out = []
        for p in self.folder.glob(f"{PREFIX}*"):
            track = self.db.get_track(p.stem) if p.suffix != ".part" else None
            if track:
                st = p.stat()
                out.append({**track, "size": st.st_size, "received_at": st.st_mtime,
                            "expires_at": st.st_mtime + config.FILE_DAYS * 86400})
        return sorted(out, key=lambda f: f["received_at"], reverse=True)

    # ---- receiving ----------------------------------------------------------------------
    def check_size(self, size: int) -> None:
        if size > config.FILE_MAX_MB * 1024 * 1024:
            raise BadRequest(f"the file is too big (the limit is {config.FILE_MAX_MB} MB)")

    async def save(self, chunks: AsyncIterator[bytes], filename: str | None) -> dict:
        """Store an upload and return its track. Anything that isn't a plain audio file is refused and not kept."""
        self.folder.mkdir(parents=True, exist_ok=True)
        track_id = PREFIX + secrets.token_hex(8)
        part = self.folder / f"{track_id}.part"
        size = 0
        try:
            if shutil.disk_usage(self.folder).free < MIN_FREE + config.FILE_MAX_MB * 1024 * 1024:
                raise BadRequest("the Pi is low on disk space")
            with part.open("wb") as f:
                async for chunk in chunks:
                    size += len(chunk)
                    self.check_size(size)
                    f.write(chunk)
            if not size:
                raise BadRequest("the file is empty")
            ext, duration, tags = await self._probe(part)
            part.rename(self.folder / f"{track_id}.{ext}")
        finally:
            part.unlink(missing_ok=True)
        title = _clean(tags.get("title", "")) or _clean(Path(filename or "").stem)
        track = {"id": track_id, "title": title or f"Sent file {datetime.now():%d %b %H:%M}",
                 "channel": _clean(tags.get("artist", "")) or "Sent from phone", "duration": duration, "thumbnail": None}
        self.db.upsert_track(track)
        log.info("received %s (%s, %.1f MB)", track_id, ext, size / 1e6)
        return track

    @staticmethod
    async def _probe(path: Path) -> tuple[str, float | None, dict]:
        proc = await asyncio.create_subprocess_exec(
            "ffprobe", "-v", "error", "-protocol_whitelist", "file", "-format_whitelist", ",".join(FORMATS),
            "-show_entries", "format=format_name,duration:format_tags=title,artist:stream=codec_type", "-of", "json",
            str(path), stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)
        try:
            out, _ = await asyncio.wait_for(proc.communicate(), 30)
        except asyncio.TimeoutError:
            proc.kill()
            raise BadRequest("could not read the file")
        info = json.loads(out or "{}") if proc.returncode == 0 else {}
        fmt = info.get("format") or {}
        ext = FORMATS.get(fmt.get("format_name", "").split(",")[0])
        if not ext or not any(s.get("codec_type") == "audio" for s in info.get("streams", [])):
            raise BadRequest("that is not an audio file the Pi can play")
        tags = {k.lower(): v for k, v in (fmt.get("tags") or {}).items()}
        return ext, float(fmt["duration"]) if fmt.get("duration") else None, tags

    # ---- deleting -----------------------------------------------------------------------
    def delete(self, track_id: str) -> None:
        self.path(track_id).unlink(missing_ok=True)
        self.db.delete_track(track_id)

    def cleanup(self, keep: str | None = None) -> list[str]:
        """Delete files older than FILE_DAYS (except `keep`, the one playing) and abandoned uploads."""
        now, gone = time.time(), []
        for p in self.folder.glob(f"{PREFIX}*"):
            age = now - p.stat().st_mtime
            if p.suffix == ".part":
                if age > 3600:
                    p.unlink(missing_ok=True)
            elif age > config.FILE_DAYS * 86400 and p.stem != keep:
                p.unlink(missing_ok=True)
                self.db.delete_track(p.stem)
                gone.append(p.stem)
        if gone:
            log.info("deleted %s file(s) older than %g days", len(gone), config.FILE_DAYS)
        return gone
