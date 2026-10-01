"""Minimal async client for mpv's JSON IPC socket."""
from __future__ import annotations

import asyncio
import json
import logging
from typing import Any, Callable

from .errors import MpvError

log = logging.getLogger(__name__)


class MpvClient:
    def __init__(self, socket_path: str):
        self.socket_path = socket_path
        self.on_event: Callable[[dict], None] | None = None
        self._writer: asyncio.StreamWriter | None = None
        self._pending: dict[int, asyncio.Future] = {}
        self._next_id = 1
        self._task: asyncio.Task | None = None

    async def start(self) -> None:
        self._task = asyncio.create_task(self._run(), name="mpv-reader")

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()

    @property
    def connected(self) -> bool:
        return self._writer is not None

    async def _run(self) -> None:
        # Keep (re)connecting; mpv may start after us or be restarted.
        while True:
            try:
                reader, writer = await asyncio.open_unix_connection(self.socket_path)
            except (OSError, ConnectionError):
                await asyncio.sleep(1)
                continue
            self._writer = writer
            log.info("connected to mpv at %s", self.socket_path)
            try:
                while line := await reader.readline():
                    self._dispatch(line)
            except (OSError, ConnectionError):
                pass
            finally:
                self._writer = None
                for fut in self._pending.values():
                    if not fut.done():
                        fut.set_exception(MpvError("mpv connection lost"))
                self._pending.clear()
                writer.close()
            log.warning("mpv connection closed, retrying")
            await asyncio.sleep(1)

    def _dispatch(self, line: bytes) -> None:
        try:
            msg = json.loads(line)
        except ValueError:
            return
        if "request_id" in msg:
            fut = self._pending.pop(msg["request_id"], None)
            if fut and not fut.done():
                fut.set_result(msg)
        elif "event" in msg and self.on_event:
            try:
                self.on_event(msg)
            except Exception:
                log.exception("mpv event handler failed")

    async def command(self, *args: Any, timeout: float = 10) -> Any:
        if not self._writer:
            raise MpvError("mpv is not running (is mpv-idle.service up?)")
        rid = self._next_id
        self._next_id += 1
        fut: asyncio.Future = asyncio.get_running_loop().create_future()
        self._pending[rid] = fut
        self._writer.write(json.dumps({"command": list(args), "request_id": rid}).encode() + b"\n")
        try:
            msg = await asyncio.wait_for(fut, timeout)
        except asyncio.TimeoutError:
            self._pending.pop(rid, None)
            raise MpvError(f"mpv command timed out: {args[0]}")
        if msg.get("error") != "success":
            raise MpvError(f"mpv: {msg.get('error')} ({args[0]})")
        return msg.get("data")

    async def get(self, prop: str, default: Any = None) -> Any:
        """Read a property; returns `default` if it is currently unavailable (e.g. nothing loaded)."""
        try:
            return await self.command("get_property", prop)
        except MpvError as e:
            if "unavailable" in str(e) or "not found" in str(e):
                return default
            raise

    async def set(self, prop: str, value: Any) -> None:
        await self.command("set_property", prop, value)
