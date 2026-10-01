"""Time-of-day schedules. Runs inside the backend so it works with no client open."""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime

from . import config, ytdlp
from .audio import Audio
from .db import Database
from .errors import NotFound, PiPlayerError
from .player import Player

log = logging.getLogger(__name__)


class Scheduler:
    def __init__(self, db: Database, player: Player, audio: Audio):
        self.db, self.player, self.audio = db, player, audio
        self._fired: set[tuple[int, str, str]] = set()
        self._stop_task: asyncio.Task | None = None

    async def loop(self) -> None:
        while True:
            try:
                self._tick(datetime.now())
            except Exception:
                log.exception("scheduler tick failed")
            await asyncio.sleep(15)

    def _tick(self, now: datetime) -> None:
        hhmm, today = now.strftime("%H:%M"), now.strftime("%Y-%m-%d")
        self._fired = {k for k in self._fired if k[1] == today}
        for s in self.db.list_schedules():
            key = (s["id"], today, s["time"])
            if (s["enabled"] and s["time"] == hhmm and now.weekday() in s["days"]
                    and key not in self._fired):
                self._fired.add(key)
                log.info("schedule %s (%s) firing", s["id"], s["name"])
                asyncio.create_task(self.run(s))

    async def run(self, s: dict) -> None:
        """Wake/switch destination, resolve the item sequence now, play it, hard-stop after the duration."""
        busy = self.player.current is not None
        if busy and config.SCHEDULE_CONFLICT == "skip":
            log.info("schedule %s skipped: something is already playing", s["id"])
            return

        self._cancel_stop()
        try:
            if s.get("destination_id"):
                await self.audio.select(s["destination_id"])
            tracks = await self._resolve(s["items"])
            if not tracks:
                log.warning("schedule %s resolved to no tracks", s["id"])
                return
            await self.player.play_tracks(tracks)
        except PiPlayerError as e:
            log.error("schedule %s failed: %s", s["id"], e)
            return
        self._stop_task = asyncio.create_task(self._hard_stop(s["duration_min"] * 60))

    async def _resolve(self, items: list[dict]) -> list[dict]:
        tracks: list[dict] = []
        for it in items:
            try:
                kind = it["type"]
                if kind == "track":
                    tracks.append(self.db.get_track(it["targetId"]) or {"id": it["targetId"]})
                elif kind == "playlist":
                    pl = self.db.get_playlist(int(it["targetId"]))
                    if not pl:
                        raise NotFound(f"playlist {it['targetId']} no longer exists")
                    tracks.extend(pl["tracks"])
                elif kind == "search":
                    # Always search fresh; the top result changes daily.
                    results = await ytdlp.search(it["searchQuery"], 1)
                    if results:
                        self.db.upsert_track(results[0])
                        tracks.append(results[0])
                    else:
                        log.warning("search '%s' returned nothing", it["searchQuery"])
            except (PiPlayerError, ValueError, KeyError) as e:
                log.error("skipping schedule item %s: %s", it, e)
        return tracks

    async def _hard_stop(self, seconds: float) -> None:
        await asyncio.sleep(seconds)
        log.info("schedule duration elapsed, stopping")
        self.player.queue.clear()
        await self.player.stop()

    def _cancel_stop(self) -> None:
        if self._stop_task:
            self._stop_task.cancel()
            self._stop_task = None
