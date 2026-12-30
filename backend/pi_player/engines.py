"""Playback engines. `Player` keeps the queue, clips and favorites; an engine does the actual playing.

Both engines expose the same small interface:
    kind                     "mpv" or "cast"
    on_ended(error: bool)    set by Player; called when a track finishes by itself (or fails)
    load(url, start, end, meta, mime)   start playing and return once audio is running
    set_pause(paused), seek(position, relative=False), stop()
    status()                 {"state": "playing"|"paused"|"idle", "position", "duration"}
"""
from __future__ import annotations

import asyncio
from typing import Callable

from .errors import PlayerError
from .mpv import MpvClient


class MpvEngine:
    kind = "mpv"

    def __init__(self, mpv: MpvClient):
        self.mpv = mpv
        self.on_ended: Callable[[bool], None] | None = None
        self._loaded = asyncio.Event()
        mpv.on_event = self._on_event

    @property
    def connected(self) -> bool:
        return self.mpv.connected

    def _on_event(self, ev: dict) -> None:
        name = ev.get("event")
        if name == "file-loaded":
            self._loaded.set()
        elif name == "end-file":
            # "stop"/"quit"/"redirect" come from our own loadfile/stop calls; only react to natural ends
            reason = ev.get("reason")
            if reason in ("eof", "error") and self.on_ended:
                self.on_ended(reason == "error")

    async def load(self, url: str, start: float, end: float | None, meta: dict | None = None, mime: str | None = None,
                   paused: bool = False) -> None:
        self._loaded.clear()
        # Load playing and pause once the file is up: loading with pause already set makes the YouTube stream fail
        # (HTTP 403 through the proxy), so a paused carry-over to another output never started. To keep that start
        # silent, mpv's own mute is set for the load and cleared after the pause (the output's mute is not touched).
        if paused:
            await self.mpv.set("mute", True)
        try:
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
            if paused:
                await self.mpv.set("pause", True)
        finally:
            if paused:
                await self.mpv.set("mute", False)

    async def set_pause(self, paused: bool) -> None:
        await self.mpv.set("pause", paused)

    async def seek(self, position: float, relative: bool = False) -> None:
        await self.mpv.command("seek", position, "relative" if relative else "absolute")

    async def stop(self) -> None:
        await self.mpv.command("stop")

    async def position(self) -> float | None:
        return await self.mpv.get("time-pos")

    async def status(self) -> dict:
        paused = await self.mpv.get("pause", False)
        return {
            "state": "paused" if paused else "playing",
            "position": await self.mpv.get("time-pos"),
            "duration": await self.mpv.get("duration"),
        }
