"""Google Cast engine: the Pi tells a Google Home / Chromecast which URL to play and the speaker fetches it itself.

pychromecast is thread based, so its calls run in worker threads and its status callbacks are bounced back onto the
event loop. The speaker reads audio from the Pi over the LAN, through the chunking proxy on the main port.
"""
from __future__ import annotations

import asyncio
import logging
import socket
import time
from typing import Awaitable, Callable

from .errors import EngineError

log = logging.getLogger(__name__)

CONNECT_TIMEOUT = 12
START_TIMEOUT = 25
DEFAULT_RECEIVER = "CC1AD845"  # Cast "Default Media Receiver", the app that plays a URL
END_POLL = 0.4
MIME = {"m4a": "audio/mp4", "mp4": "audio/mp4", "webm": "audio/webm", "opus": "audio/ogg", "mp3": "audio/mpeg",
        "ogg": "audio/ogg", "aac": "audio/aac", "wav": "audio/wav", "flac": "audio/flac"}


class CastEngine:
    kind = "cast"

    def __init__(self):
        self.on_ended: Callable[[bool], None] | None = None
        self._loop: asyncio.AbstractEventLoop | None = None
        self._zc = None
        self._browser = None
        self._cast = None
        self._name: str | None = None
        self._started = asyncio.Event()
        self._ended_session: int | None = None
        self._end: float | None = None
        self._end_task: asyncio.Task | None = None
        self._loaded_at = 0.0
        self._last_seen: tuple | None = None
        self.before_load: Callable[[], Awaitable[None]] | None = None  # set by Audio: free the speaker from Bluetooth

    # ---- discovery & connection ---------------------------------------------------------
    def start(self) -> None:
        """Begin listening for Cast devices on the LAN (cheap; safe to call twice)."""
        if self._browser:
            return
        import pychromecast
        import zeroconf
        from pychromecast.discovery import CastBrowser, SimpleCastListener

        self._loop = asyncio.get_running_loop()
        self._zc = zeroconf.Zeroconf()
        self._browser = CastBrowser(SimpleCastListener(lambda *_: None), self._zc)
        self._browser.start_discovery()
        self._pychromecast = pychromecast

    def stop_discovery(self) -> None:
        if self._cast:
            try:
                self._cast.disconnect(timeout=3)
            except Exception:
                log.debug("cast disconnect failed", exc_info=True)
        if self._browser:
            self._browser.stop_discovery()
        if self._zc:
            self._zc.close()
        self._browser = self._zc = self._cast = None

    def _find(self, name: str):
        for info in list(self._browser.devices.values()) if self._browser else []:
            if info.friendly_name.lower() == name.lower():
                return info
        return None

    def is_available(self, name: str) -> bool:
        return self._find(name) is not None

    def host_of(self, name: str) -> str | None:
        info = self._find(name)
        return info.host if info else None

    async def connect(self, name: str) -> None:
        self.start()
        if self._cast and self._name == name and self._cast.socket_client.is_alive():
            return
        deadline = time.monotonic() + CONNECT_TIMEOUT
        info = self._find(name)
        while not info and time.monotonic() < deadline:
            await asyncio.sleep(0.5)  # discovery is still warming up
            info = self._find(name)
        if not info:
            raise EngineError(f"Cast device '{name}' was not found on the network")
        await self._drop()
        try:
            cast = await asyncio.to_thread(self._connect_blocking, info)
        except Exception as e:
            raise EngineError(f"could not connect to '{name}': {e}")
        self._cast, self._name = cast, name
        log.info("connected to Cast device %s (%s)", name, info.host)

    def _connect_blocking(self, info):
        cast = self._pychromecast.get_chromecast_from_cast_info(info, self._zc)
        cast.wait(timeout=CONNECT_TIMEOUT)
        cast.media_controller.register_status_listener(self)
        cast.register_connection_listener(self)
        return cast

    async def _drop(self) -> None:
        cast, self._cast, self._name = self._cast, None, None
        if cast:
            await asyncio.to_thread(lambda: cast.disconnect(timeout=3))

    def local_ip(self, name: str) -> str | None:
        """The Pi's address on the LAN, as that Cast device sees it."""
        host = self.host_of(name)
        if not host:
            return None
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect((host, 9))
            return s.getsockname()[0]
        except OSError:
            return None
        finally:
            s.close()

    @property
    def device_name(self) -> str | None:
        return self._name

    # ---- status callback (pychromecast thread) ------------------------------------------
    def new_media_status(self, status) -> None:
        if self._loop:
            self._loop.call_soon_threadsafe(self._media_status, status)

    def load_media_failed(self, queue_item_id, error_code) -> None:
        log.warning("Cast speaker refused the media (error %s)", error_code)

    def new_connection_status(self, status) -> None:
        log.info("Cast connection: %s", status.status)

    def _media_status(self, status) -> None:
        state = status.player_state
        seen = (state, status.idle_reason)
        if seen != self._last_seen:
            self._last_seen = seen
            log.info("Cast media status: %s%s (session %s)", state,
                     f", idle reason {status.idle_reason}" if status.idle_reason else "", status.media_session_id)
        if state in ("PLAYING", "PAUSED", "BUFFERING"):
            self._started.set()
        elif state == "IDLE" and status.idle_reason in ("FINISHED", "ERROR"):
            self._finished(status.media_session_id, status.idle_reason == "ERROR")

    def _finished(self, session: int | None, error: bool) -> None:
        if session is not None and session == self._ended_session:
            return  # the speaker repeats status updates; react to each track end once
        self._ended_session = session
        if self.on_ended:
            self.on_ended(error)

    # ---- transport ----------------------------------------------------------------------
    @staticmethod
    async def _call(fn, *args, **kwargs):
        """Run a blocking pychromecast call; its errors (timeouts, 'Failed to execute', lost connection) become EngineError."""
        try:
            return await asyncio.to_thread(fn, *args, **kwargs)
        except Exception as e:
            raise EngineError(f"Cast speaker: {e}")

    def _need(self):
        if not self._cast:
            raise EngineError("no Cast speaker is connected")
        return self._cast

    async def load(self, url: str, start: float, end: float | None, meta: dict | None = None, mime: str | None = None,
                   paused: bool = False) -> None:
        cast = self._need()
        meta = meta or {}
        if self.before_load:
            await self.before_load()
        self._cancel_end()
        self._started.clear()
        self._end = end
        self._last_seen = None
        log.info("Cast load: %s (start %.0fs) from %s/...", meta.get("title"), start, url.rsplit("/", 1)[0])
        if cast.app_id != DEFAULT_RECEIVER:
            # e.g. "Bluetooth Audio": that app ignores LOAD, so start the media receiver first
            log.info("Cast speaker is running %r; launching the media receiver", cast.app_display_name)
            await self._call(cast.start_app, DEFAULT_RECEIVER)
        # Load playing and pause once it is up (same as MpvEngine.load). For a paused carry-over the speaker is muted
        # for the load, and its previous mute state is put back afterwards.
        was_muted = bool((self.volume() or (0, False))[1])
        if paused:
            await self._call(cast.set_volume_muted, True)
        try:
            await self._call(
                cast.media_controller.play_media, url, MIME.get(mime or "", mime or "audio/mp4"),
                title=meta.get("title"), thumb=meta.get("thumbnail"), current_time=start if start > 1 else 0,
                autoplay=True, stream_type="BUFFERED",
            )
            try:
                await asyncio.wait_for(self._started.wait(), START_TIMEOUT)
            except asyncio.TimeoutError:
                log.warning("Cast speaker did not start within %ss; last media status: %s", START_TIMEOUT, self._last_seen)
                raise EngineError("the Cast speaker did not start playing")
            if paused:
                await self._call(cast.media_controller.pause)
        finally:
            if paused:
                await self._call(cast.set_volume_muted, was_muted)
        self._loaded_at = time.monotonic()
        self._ended_session = None
        if end is not None:
            self._end_task = asyncio.create_task(self._watch_end(end))

    def _cancel_end(self) -> None:
        if self._end_task:
            self._end_task.cancel()
            self._end_task = None
        self._end = None

    async def _watch_end(self, end: float) -> None:
        """Cast has no 'stop at' setting, so a clip's end is enforced here."""
        mc = self._need().media_controller
        while True:
            await asyncio.sleep(END_POLL)
            st = mc.status
            if st.player_state == "PLAYING" and st.adjusted_current_time >= end - 0.2:
                self._end_task = None
                session = st.media_session_id
                try:
                    await self._call(mc.stop)
                except EngineError:
                    log.warning("could not stop the Cast speaker at the clip end", exc_info=True)
                self._finished(session, False)
                return

    async def set_pause(self, paused: bool) -> None:
        mc = self._need().media_controller
        await self._call(mc.pause if paused else mc.play)

    async def seek(self, position: float, relative: bool = False) -> None:
        mc = self._need().media_controller
        if relative:
            position = (mc.status.adjusted_current_time or 0) + position
        await self._call(mc.seek, max(0.0, position))

    async def stop(self) -> None:
        self._cancel_end()
        mc = self._cast.media_controller if self._cast else None
        if mc and mc.status.player_state in ("PLAYING", "PAUSED", "BUFFERING"):  # stop fails when nothing is playing
            await self._call(mc.stop)

    async def position(self) -> float | None:
        if not self._cast:
            return None
        st = self._cast.media_controller.status
        return st.adjusted_current_time if st.player_state in ("PLAYING", "PAUSED", "BUFFERING") else None

    async def status(self) -> dict:
        st = self._need().media_controller.status
        state = {"PLAYING": "playing", "BUFFERING": "playing", "PAUSED": "paused"}.get(st.player_state, "idle")
        if state == "idle" and time.monotonic() - self._loaded_at < 3:
            state = "playing"  # a track just started; the speaker's status can lag
        return {
            "state": state,
            "position": st.adjusted_current_time if state != "idle" else None,
            "duration": st.duration,
        }

    # ---- volume -------------------------------------------------------------------------
    def volume(self) -> tuple[int, bool] | None:
        """(level 0-100, muted) as the speaker reports it, or None if not connected."""
        if not self._cast or not self._cast.status:
            return None
        s = self._cast.status
        return round((s.volume_level or 0) * 100), bool(s.volume_muted)

    async def set_volume(self, level: int) -> None:
        cast = self._need()
        await self._call(cast.set_volume, level / 100)

    async def set_muted(self, muted: bool) -> None:
        cast = self._need()
        await self._call(cast.set_volume_muted, muted)
