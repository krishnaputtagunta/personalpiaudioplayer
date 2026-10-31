"""Time-of-day schedules. Runs inside the backend so it works with no client open."""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime

from . import config, ytdlp
from .audio import Audio
from .db import Database
from .errors import BadRequest, NotFound, PiPlayerError
from .player import Player

log = logging.getLogger(__name__)


class Scheduler:
    def __init__(self, db: Database, player: Player, audio: Audio):
        self.db, self.player, self.audio = db, player, audio
        self._fired: set[tuple[int, str, str]] = set()
        self._stop_task: asyncio.Task | None = None
        # (volume to go back to, level the schedule set) while a schedule's target volume is in effect
        self._restore: tuple[int, int] | None = None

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

    async def run(self, s: dict, raise_errors: bool = False) -> None:
        """Wake/switch destination, resolve the item sequence now, play it, hard-stop after the duration.

        `raise_errors` is for "Run now" from the UI, so a failure (speaker missing, nothing found) is reported
        instead of only logged."""
        busy = self.player.current is not None
        if busy and config.SCHEDULE_CONFLICT == "skip":
            log.info("schedule %s skipped: something is already playing", s["id"])
            return

        self.cancel()
        try:
            if s.get("destination_id"):
                await self.audio.select(s["destination_id"])
            await self._apply_volume(s.get("volume"))
            tracks = await self._resolve(s["items"])
            if not tracks:
                log.warning("schedule %s resolved to no tracks", s["id"])
                await self._restore_volume()
                if raise_errors:
                    raise BadRequest("nothing to play: every item failed or found no result")
                return
            await self.player.play_tracks(tracks)
        except PiPlayerError as e:
            log.error("schedule %s failed: %s", s["id"], e)
            await self._restore_volume()
            if raise_errors:
                raise
            return
        # The hard stop only applies to what this run started; see _hard_stop.
        ids = {t["id"] for t in tracks}
        self._stop_task = asyncio.create_task(self._hard_stop(s["duration_min"] * 60, ids))

    @staticmethod
    def _ranged(track: dict, item: dict) -> dict:
        """Apply the item's optional start/end (skip an intro, or play only a portion)."""
        out = dict(track)
        if item.get("start") is not None:
            out["start"] = item["start"]
        if item.get("end") is not None:
            out["end"] = item["end"]
        return out

    async def _resolve(self, items: list[dict]) -> list[dict]:
        tracks: list[dict] = []
        for it in items:
            try:
                kind = it["type"]
                if kind == "track":
                    meta = self.db.get_track(it["targetId"]) or {"id": it["targetId"]}
                    tracks.append(self._ranged(meta, it))
                elif kind == "playlist":
                    pl = self.db.get_playlist(int(it["targetId"]))
                    if not pl:
                        raise NotFound(f"playlist {it['targetId']} no longer exists")
                    tracks.extend(pl["tracks"])  # entries carry their own clip ranges
                elif kind == "search":
                    # Always search fresh; the top result changes daily.
                    results = await ytdlp.search(it["searchQuery"], 1)
                    if results:
                        self.db.upsert_track(results[0])
                        tracks.append(self._ranged(results[0], it))
                    else:
                        log.warning("search '%s' returned nothing", it["searchQuery"])
            except (PiPlayerError, ValueError, KeyError) as e:
                log.error("skipping schedule item %s: %s", it, e)
        return tracks

    async def _hard_stop(self, seconds: float, track_ids: set[str]) -> None:
        await asyncio.sleep(seconds)
        # If the user has since started something else, leave it alone (and its volume).
        cur = self.player.current
        if cur and cur["id"] in track_ids:
            log.info("schedule duration elapsed, stopping")
            self.player.queue.clear()
            await self.player.stop()
            await self._restore_volume()
        elif cur is None:
            log.info("schedule duration elapsed; it had already finished")
            await self._restore_volume()
        else:
            log.info("schedule duration elapsed; something else is playing, leaving it")
            self._restore = None

    def cancel(self) -> None:
        """Forget the pending hard stop (a manual Stop or a new run ends the schedule's hold on playback)."""
        if self._stop_task:
            self._stop_task.cancel()
            self._stop_task = None

    async def stop_run(self) -> None:
        """A manual Stop ends the schedule's run: forget its hard stop and give the volume back."""
        self.cancel()
        await self._restore_volume()

    async def _apply_volume(self, level: int | None) -> None:
        """Set the schedule's target volume (unmuting if needed) before anything plays."""
        if level is None:
            return
        await self.audio.refresh_volume()
        # If an earlier schedule's volume is still in effect, keep its saved original, not its level.
        prev = self._restore[0] if self._restore else self.audio.volume
        if self.audio.muted:
            await self.audio.set_mute(False)
        await self.audio.set_volume(level)
        self._restore = (prev, level)
        log.info("schedule volume %s%% (will return to %s%%)", level, prev)

    async def _restore_volume(self) -> None:
        """Go back to the volume from before the schedule, unless someone changed it in the meantime."""
        if not self._restore:
            return
        prev, level = self._restore
        self._restore = None
        try:
            await self.audio.refresh_volume()
            if self.audio.volume == level:
                await self.audio.set_volume(prev)
                log.info("schedule finished; volume back to %s%%", prev)
        except PiPlayerError as e:
            log.warning("could not restore the volume: %s", e)
