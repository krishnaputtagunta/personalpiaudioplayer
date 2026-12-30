"""Playback state: current track, queue, repeat, sleep timer, favorite-position saving."""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Literal

from . import config, streamproxy, ytdlp
from .audio import Audio
from .cast import MIME, CastEngine
from .db import Database
from .engines import MpvEngine
from .errors import BadRequest, EngineError, NotFound, PlayerError, StreamRefused
from .files import CLEANUP_INTERVAL, Files, is_file

log = logging.getLogger(__name__)

STREAM_ATTEMPTS = 4  # each takes ~3.5 s; with ~20% bad URLs, four in a row is about 1 play in 600

Repeat = Literal["off", "one", "queue"]
POSITION_SAVE_INTERVAL = 5
MAX_CONSECUTIVE_FAILURES = 3
# A Cast speaker plays AAC in an mp4 container reliably; Opus/webm is hit and miss.
CAST_FORMAT = "bestaudio[ext=m4a]/bestaudio[acodec^=mp4a]/bestaudio/best"


class Player:
    def __init__(self, mpv: MpvEngine, cast: CastEngine, audio: Audio, db: Database, files: Files):
        self.mpv_engine, self.cast, self.audio, self.db, self.files = mpv, cast, audio, db, files
        self._engine = self.engine  # the engine playback is currently on
        self.current: dict | None = None
        self.clip: dict | None = None  # {"start", "end"} while a clip (portion) is playing
        self.queue: list[dict] = []
        self.repeat: Repeat = "off"
        self._lock = asyncio.Lock()
        self._failures = 0
        self._sleep_task: asyncio.Task | None = None
        self._sleep_deadline: float | None = None
        self._tasks: set[asyncio.Task] = set()
        mpv.on_ended = lambda error: self._engine_ended(mpv, error)
        cast.on_ended = lambda error: self._engine_ended(cast, error)
        audio.on_output_change = self.follow_output

    # ---- engines ------------------------------------------------------------------------
    @property
    def engine(self) -> MpvEngine | CastEngine:
        """The engine for the active output: Cast speakers play themselves, everything else goes through mpv."""
        return self.cast if self.audio.is_cast else self.mpv_engine

    def _spawn(self, coro) -> None:
        t = asyncio.create_task(coro)
        self._tasks.add(t)
        t.add_done_callback(self._tasks.discard)

    def _engine_ended(self, engine, error: bool) -> None:
        if engine is self._engine:  # ignore a stale engine finishing after we switched outputs
            self._spawn(self._advance(error=error))

    async def follow_output(self) -> None:
        """The output changed. If it moved between mpv and Cast, carry on playing the current track on the new one."""
        new, old = self.engine, self._engine
        if new is old:
            return
        self._engine = new
        if not self.current:
            try:
                await old.stop()  # nothing we know of is playing, but the old engine may still be (see _play_locked)
            except EngineError:
                pass
            return
        item = self._item()
        paused = False
        try:
            paused = (await old.status())["state"] == "paused"  # a paused track stays paused on the new output
            pos = await old.position()
            await old.stop()
        except EngineError:
            pos = None
        start, end = self._range(item)
        try:
            async with self._lock:
                await self._play_locked(item["id"], max(start, pos or 0.0), end, paused=paused)
        except Exception as e:
            log.warning("could not carry playback over to the new output: %s", e)
            self.current = self.clip = None

    async def position(self) -> float | None:
        try:
            return await self.engine.position()
        except EngineError:
            return None

    # ---- transport ----------------------------------------------------------------------
    async def play(self, track_id: str, start: float = 0.0, end: float | None = None) -> dict:
        async with self._lock:
            return await self._play_locked(track_id, start, end)

    async def _play_locked(self, track_id: str, start: float, end: float | None, paused: bool = False) -> dict:
        if end is not None and end <= start:
            raise BadRequest("clip end must be after its start")
        engine = self._engine = self.engine
        casting = engine.kind == "cast"
        # Only one engine may play. mpv can still be playing something this process forgot (e.g. after a restart).
        try:
            await (self.mpv_engine if casting else self.cast).stop()
        except EngineError:
            pass
        meta, url, info = await self._open_stream(track_id, casting)
        self.db.upsert_track(meta)
        await engine.load(url, start, end, meta, info["ext"], paused=paused)
        self.current = meta
        self.db.add_history(meta["id"])
        self.clip = {"start": start, "end": end} if end is not None else None
        return meta

    async def _open_stream(self, track_id: str, casting: bool) -> tuple[dict, str, dict]:
        """Resolve a playable URL, asking YouTube for a new one when it hands out a bad one (see streamproxy.register)."""
        # A Cast speaker can't reach localhost, so it gets the Pi's LAN address instead.
        base = None
        if casting:
            ip = self.cast.local_ip(self.cast.device_name or "")
            base = f"http://{ip}:{config.PORT}" if ip else None
        if is_file(track_id):
            path = self.files.path(track_id)
            ext = path.suffix[1:]
            url = str(path)
            if casting:
                if not base:
                    raise EngineError("the Cast speaker is not reachable")
                url = streamproxy.register_file(url, MIME.get(ext, "application/octet-stream"), base)
            return self.db.get_track(track_id), url, {"ext": ext, "protocol": "file", "live": False, "headers": {}}
        for attempt in range(1, STREAM_ATTEMPTS + 1):
            meta, url, info = await ytdlp.resolve_stream(track_id, CAST_FORMAT if casting else "bestaudio/best")
            if info["protocol"] not in ("https", "http") or info["live"]:
                return meta, url, info
            # Read it through the chunking proxy so YouTube doesn't throttle long files (see streamproxy.py).
            try:
                return meta, await streamproxy.register(url, info["headers"], base) or url, info
            except StreamRefused as e:
                log.warning("%s: %s, attempt %s of %s", track_id, e, attempt, STREAM_ATTEMPTS)
                if attempt == STREAM_ATTEMPTS:
                    raise

    # ---- files sent from a phone --------------------------------------------------------
    def _drop_from_queue(self, track_ids: list[str]) -> None:
        self.queue = [t for t in self.queue if t["id"] not in track_ids]

    async def delete_file(self, track_id: str) -> None:
        self.files.path(track_id)  # 404 if it isn't there
        if self.current and self.current["id"] == track_id:
            await self.stop()
        self.files.delete(track_id)
        self._drop_from_queue([track_id])

    async def file_cleanup_loop(self) -> None:
        while True:
            try:
                self._drop_from_queue(self.files.cleanup(keep=self.current["id"] if self.current else None))
            except Exception:
                log.exception("file cleanup failed")
            await asyncio.sleep(CLEANUP_INTERVAL)

    def current_item(self) -> dict | None:
        """The playing track as a queue/playlist item, keeping its clip range."""
        return self._item() if self.current else None

    def _item(self) -> dict:
        """The current track as a queue item (keeps its clip range, if any)."""
        item = dict(self.current)
        if self.clip:
            item.update(start=self.clip["start"], end=self.clip["end"])
        return item

    @staticmethod
    def _range(item: dict) -> tuple[float, float | None]:
        return float(item.get("start") or 0), item.get("end")

    async def pause(self) -> None:
        await self.engine.set_pause(True)
        await self._persist_position()

    async def resume(self) -> None:
        if not self.current:
            raise PlayerError("nothing is loaded")
        await self.engine.set_pause(False)

    async def stop(self) -> None:
        await self._persist_position()
        self.current = self.clip = None
        try:
            await self.engine.stop()
        except EngineError:
            pass

    async def seek(self, position: float) -> None:
        if not self.current:
            raise PlayerError("nothing is playing")
        await self.engine.seek(max(0.0, position))
        await self._persist_position()

    async def seek_relative(self, delta: float) -> None:
        if not self.current:
            raise PlayerError("nothing is playing")
        await self.engine.seek(delta, relative=True)
        await self._persist_position()

    async def next(self) -> None:
        if not self.queue and self.repeat != "queue":
            await self.stop()
            return
        await self._advance(skipped=True)

    # ---- queue --------------------------------------------------------------------------
    async def _advance(self, error: bool = False, skipped: bool = False) -> None:
        cur = self.current
        if error:
            self._failures += 1
            if self._failures >= MAX_CONSECUTIVE_FAILURES:
                log.error("too many consecutive playback failures, going idle")
                self.current = self.clip = None
                return
        else:
            self._failures = 0
            if cur and not self.clip and not skipped and self.db.is_favorite(cur["id"]):
                self.db.set_favorite_position(cur["id"], None)  # finished: nothing to resume

        if self.repeat == "one" and cur and not error and not skipped:
            nxt = self._item()
        else:
            if self.repeat == "queue" and cur and not error:
                self.queue.append(self._item())  # rotate, so the queue loops (live, not a snapshot)
            nxt = self.queue.pop(0) if self.queue else None

        if nxt is None:
            self.current = self.clip = None
            return
        try:
            await self.play(nxt["id"], *self._range(nxt))
        except Exception as e:
            log.warning("could not play %s: %s", nxt["id"], e)
            await self._advance(error=True)

    def set_queue(self, tracks: list[dict]) -> None:
        for t in tracks:
            self.db.upsert_track(t)
        self.queue = list(tracks)

    def queue_add(self, track: dict, next_: bool = False) -> None:
        self.db.upsert_track(track)
        self.queue.insert(0, track) if next_ else self.queue.append(track)

    def queue_remove(self, index: int) -> None:
        self._check_index(index)
        del self.queue[index]

    def queue_move(self, from_index: int, to_index: int) -> None:
        self._check_index(from_index)
        self._check_index(to_index)
        self.queue.insert(to_index, self.queue.pop(from_index))

    async def queue_play(self, index: int) -> None:
        """Jump to a queued item: it plays now and the items before it are dropped."""
        self._check_index(index)
        item = self.queue[index]
        del self.queue[: index + 1]
        await self.play(item["id"], *self._range(item))

    async def play_tracks(self, tracks: list[dict]) -> None:
        """Replace the queue with `tracks` and start the first one."""
        if not tracks:
            raise BadRequest("nothing to play")
        self.set_queue(tracks[1:])
        await self.play(tracks[0]["id"], *self._range(tracks[0]))

    def _check_index(self, i: int) -> None:
        if not 0 <= i < len(self.queue):
            raise NotFound(f"queue has no item at index {i}")

    # ---- modes --------------------------------------------------------------------------
    def set_sleep(self, minutes: int | None) -> None:
        if self._sleep_task:
            self._sleep_task.cancel()
            self._sleep_task = None
        self._sleep_deadline = None
        if minutes:
            self._sleep_deadline = time.monotonic() + minutes * 60
            self._sleep_task = asyncio.create_task(self._sleep_then_stop(minutes * 60))

    async def _sleep_then_stop(self, seconds: float) -> None:
        await asyncio.sleep(seconds)
        self._sleep_task = self._sleep_deadline = None
        log.info("sleep timer fired")
        self.queue.clear()
        await self.stop()

    # ---- state --------------------------------------------------------------------------
    async def now_playing(self) -> dict:
        await self.audio.sync_volume()
        state, position, duration = "idle", None, None
        if self.current:
            try:
                st = await self.engine.status()
                state, position, duration = st["state"], st["position"], st["duration"]
            except EngineError:
                state = "idle"
        remaining = None
        if self._sleep_deadline:
            remaining = max(0, int(self._sleep_deadline - time.monotonic()))
        track = None
        if self.current:
            track = {**self.current, "duration": duration or self.current.get("duration"),
                     "favorite": self.db.is_favorite(self.current["id"])}
        return {
            "state": state, "track": track, "position": position, "duration": duration,
            "volume": self.audio.volume, "muted": self.audio.muted,
            "repeat": self.repeat, "queue_length": len(self.queue),
            "sleep_remaining": remaining, "speaker": self.audio.active_id,
            "clip": self.clip, "mpv_connected": self.mpv_engine.connected,
        }

    # ---- favorite resume positions ------------------------------------------------------
    async def _persist_position(self) -> None:
        # Resume points belong to full tracks; a clip always replays from its start.
        if not self.current or self.clip or not self.db.is_favorite(self.current["id"]):
            return
        pos = await self.position()
        if pos is not None:
            self.db.set_favorite_position(self.current["id"], float(pos))

    async def position_loop(self) -> None:
        while True:
            await asyncio.sleep(POSITION_SAVE_INTERVAL)
            try:
                if self.current and (await self.engine.status())["state"] == "playing":
                    await self._persist_position()
            except Exception:
                log.debug("position save skipped", exc_info=True)
