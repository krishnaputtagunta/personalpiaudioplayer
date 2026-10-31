"""Playback state: current track, queue, repeat, sleep timer, favorite-position saving."""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Literal

from . import streamproxy, ytdlp
from .audio import Audio
from .db import Database
from .errors import BadRequest, MpvError, NotFound, PlayerError
from .mpv import MpvClient

log = logging.getLogger(__name__)

Repeat = Literal["off", "one", "queue"]
POSITION_SAVE_INTERVAL = 5
MAX_CONSECUTIVE_FAILURES = 3


class Player:
    def __init__(self, mpv: MpvClient, audio: Audio, db: Database):
        self.mpv, self.audio, self.db = mpv, audio, db
        self.current: dict | None = None
        self.clip: dict | None = None  # {"start", "end"} while a clip (portion) is playing
        self.queue: list[dict] = []
        self.repeat: Repeat = "off"
        self._lock = asyncio.Lock()
        self._loaded = asyncio.Event()
        self._failures = 0
        self._sleep_task: asyncio.Task | None = None
        self._sleep_deadline: float | None = None
        self._tasks: set[asyncio.Task] = set()
        mpv.on_event = self._on_mpv_event

    # ---- mpv events ---------------------------------------------------------------------
    def _spawn(self, coro) -> None:
        t = asyncio.create_task(coro)
        self._tasks.add(t)
        t.add_done_callback(self._tasks.discard)

    def _on_mpv_event(self, ev: dict) -> None:
        name = ev.get("event")
        if name == "file-loaded":
            self._loaded.set()
        elif name == "end-file":
            # "stop"/"quit"/"redirect" come from our own loadfile/stop calls; only react to natural ends
            reason = ev.get("reason")
            if reason in ("eof", "error"):
                self._spawn(self._advance(error=reason == "error"))

    # ---- transport ----------------------------------------------------------------------
    async def play(self, track_id: str, start: float = 0.0, end: float | None = None) -> dict:
        async with self._lock:
            return await self._play_locked(track_id, start, end)

    async def _play_locked(self, track_id: str, start: float, end: float | None) -> dict:
        meta, url, info = await ytdlp.resolve_stream(track_id)
        if info["protocol"] in ("https", "http") and not info["live"]:
            # Read it through the local chunking proxy so YouTube doesn't throttle long files (see streamproxy.py).
            url = await streamproxy.register(url, info["headers"]) or url
        self.db.upsert_track(meta)
        if end is not None and end <= start:
            raise BadRequest("clip end must be after its start")
        self._loaded.clear()
        await self.mpv.set("pause", False)
        # mpv stops the file at `end` with reason "eof", so a clip ends like a short track.
        # Always (re)set it so a previous clip's end never leaks into the next track.
        await self.mpv.set("end", f"{end:.2f}" if end is not None else "none")
        await self.mpv.command("loadfile", url, "replace")
        try:
            await asyncio.wait_for(self._loaded.wait(), 25)
        except asyncio.TimeoutError:
            raise PlayerError("timed out loading the audio stream")
        if start > 1:
            await self.mpv.command("seek", start, "absolute")
        self.current = meta
        self.clip = {"start": start, "end": end} if end is not None else None
        return meta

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
        await self.mpv.set("pause", True)
        await self._persist_position()

    async def resume(self) -> None:
        if not self.current:
            raise PlayerError("nothing is loaded")
        await self.mpv.set("pause", False)

    async def stop(self) -> None:
        await self._persist_position()
        self.current = self.clip = None
        try:
            await self.mpv.command("stop")
        except MpvError:
            pass

    async def seek(self, position: float) -> None:
        if not self.current:
            raise PlayerError("nothing is playing")
        await self.mpv.command("seek", max(0.0, position), "absolute")
        await self._persist_position()

    async def seek_relative(self, delta: float) -> None:
        if not self.current:
            raise PlayerError("nothing is playing")
        await self.mpv.command("seek", delta, "relative")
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
                paused = await self.mpv.get("pause", False)
                position = await self.mpv.get("time-pos")
                duration = await self.mpv.get("duration")
                state = "paused" if paused else "playing"
            except MpvError:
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
            "clip": self.clip, "mpv_connected": self.mpv.connected,
        }

    # ---- favorite resume positions ------------------------------------------------------
    async def _persist_position(self) -> None:
        # Resume points belong to full tracks; a clip always replays from its start.
        if not self.current or self.clip or not self.db.is_favorite(self.current["id"]):
            return
        pos = await self.mpv.get("time-pos")
        if pos is not None:
            self.db.set_favorite_position(self.current["id"], float(pos))

    async def position_loop(self) -> None:
        while True:
            await asyncio.sleep(POSITION_SAVE_INTERVAL)
            try:
                if self.current and not await self.mpv.get("pause", False):
                    await self._persist_position()
            except Exception:
                log.debug("position save skipped", exc_info=True)
