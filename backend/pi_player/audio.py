"""Output destinations (Bluetooth / HDMI / wired) and volume, via PulseAudio/PipeWire (`pactl`)."""
from __future__ import annotations

import asyncio
import json
import logging
import re
import time

from typing import Awaitable, Callable

from . import config, streamproxy
from .cast import CastEngine
from .db import Database
from .errors import AudioError, EngineError, NotFound

log = logging.getLogger(__name__)


async def run(*cmd: str, stdin: str | None = None, timeout: float = 15) -> tuple[int, str, str]:
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdin=asyncio.subprocess.PIPE if stdin is not None else asyncio.subprocess.DEVNULL,
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
        )
    except FileNotFoundError:
        return 127, "", f"{cmd[0]} not installed"
    try:
        out, err = await asyncio.wait_for(
            proc.communicate(stdin.encode() if stdin is not None else None), timeout
        )
    except asyncio.TimeoutError:
        proc.kill()
        return 124, "", f"{cmd[0]} timed out"
    return proc.returncode, out.decode(errors="replace"), err.decode(errors="replace")


class Audio:
    def __init__(self, db: Database, cast: CastEngine):
        self.db = db
        self.cast = cast
        self.active_id: str | None = db.kv_get("active_speaker")
        self.on_output_change: Callable[[], Awaitable[None]] | None = None  # set by Player: move playback to the new engine
        cast.before_load = self._free_cast_bluetooth
        self.waking: str | None = None  # speaker id currently being woken (HDMI)
        self._volume = 100
        self._muted = False
        self._vol_checked = 0.0

    # ---- config -------------------------------------------------------------------------
    def _configured(self) -> list[dict]:
        try:
            return json.loads(config.SPEAKERS_PATH.read_text())
        except FileNotFoundError:
            return []
        except ValueError as e:
            raise AudioError(f"{config.SPEAKERS_PATH} is not valid JSON: {e}")

    def _get(self, speaker_id: str) -> dict:
        for s in self._configured():
            if s["id"] == speaker_id:
                return s
        raise NotFound(f"unknown speaker '{speaker_id}'")

    @property
    def is_cast(self) -> bool:
        """True when the active output is a Cast speaker (played by the Cast engine, not mpv)."""
        try:
            return bool(self.active_id) and self._get(self.active_id).get("type") == "cast"
        except (NotFound, AudioError):
            return False

    @staticmethod
    def _cast_name(spk: dict) -> str:
        return spk.get("cast_name") or spk["name"]

    # ---- sinks --------------------------------------------------------------------------
    async def _sinks(self) -> list[str]:
        rc, out, err = await run("pactl", "list", "short", "sinks")
        if rc != 0:
            raise AudioError(f"pactl failed: {err.strip()}")
        return [line.split("\t")[1] for line in out.splitlines() if "\t" in line]

    @staticmethod
    def _match(sink: str, sinks: list[str]) -> str | None:
        """Exact name, else prefix (PipeWire/Pulse suffixes like `.a2dp_sink` vary)."""
        if sink in sinks:
            return sink
        return next((s for s in sinks if s.startswith(sink)), None)

    async def list_speakers(self) -> list[dict]:
        try:
            sinks = await self._sinks()
        except AudioError:
            sinks = []
        return [
            {
                "id": s["id"], "name": s["name"], "type": s.get("type", "wired"),
                "available": (
                    self.cast.is_available(self._cast_name(s)) if s.get("type") == "cast"
                    else self._match(s["sink"], sinks) is not None or s.get("type") == "hdmi"
                ),
                "active": s["id"] == self.active_id,
                "waking": s["id"] == self.waking,
            }
            for s in self._configured()
        ]

    async def select(self, speaker_id: str) -> dict:
        spk = self._get(speaker_id)
        kind = spk.get("type", "wired")

        if kind == "cast":
            return await self._select_cast(spk)
        if kind == "bluetooth" and spk.get("mac"):
            await self._release_other_bluetooth(spk)
            await run("bluetoothctl", "connect", spk["mac"], timeout=20)
        elif kind == "hdmi":
            await self._wake_tv(spk)

        sink = None
        deadline = asyncio.get_running_loop().time() + (
            config.BT_CONNECT_TIMEOUT if kind == "bluetooth" else 3
        )
        while True:
            sink = self._match(spk["sink"], await self._sinks())
            if sink or asyncio.get_running_loop().time() >= deadline:
                break
            await asyncio.sleep(1)
        if not sink:
            raise AudioError(f"sink '{spk['sink']}' for '{spk['name']}' is not available")

        rc, _, err = await run("pactl", "set-default-sink", sink)
        if rc != 0:
            raise AudioError(f"set-default-sink failed: {err.strip()}")
        await self._move_streams(sink)
        self.active_id = speaker_id
        self.db.kv_set("active_speaker", speaker_id)
        await self.refresh_volume()
        await self._output_changed()
        return {"id": speaker_id, "name": spk["name"], "type": kind}

    async def _output_changed(self) -> None:
        if self.on_output_change:
            await self.on_output_change()

    async def _select_cast(self, spk: dict) -> dict:
        """Cast has no sink: the speaker pulls audio from the Pi, so we only connect and let it through the proxy."""
        await self._release_cast_bluetooth(spk)
        name = self._cast_name(spk)
        try:
            await self.cast.connect(name)
        except EngineError as e:
            raise AudioError(str(e))
        host = self.cast.host_of(name)
        if host:
            streamproxy.lan_clients.add(host)
        self.active_id = spk["id"]
        self.db.kv_set("active_speaker", spk["id"])
        await self.refresh_volume()
        await self._output_changed()
        return {"id": spk["id"], "name": spk["name"], "type": "cast"}

    async def _release_other_bluetooth(self, keep: dict) -> None:
        """Disconnect the other Bluetooth speakers first.

        This Pi's Bluetooth setup keeps only one A2DP (music) speaker connected at a time. A second one that
        connects gets no music profile (BlueZ logs "Unable to select SEP") and is left in call-quality headset mode,
        or drops. So switching speakers means letting go of the current one first."""
        released = False
        for s in self._configured():
            if s["id"] == keep["id"] or s.get("type") != "bluetooth" or not s.get("mac"):
                continue
            rc, out, _ = await run("bluetoothctl", "info", s["mac"])
            if rc == 0 and "Connected: yes" in out:
                log.info("releasing %s so %s can use the music slot", s["name"], keep["name"])
                await run("bluetoothctl", "disconnect", s["mac"], timeout=15)
                released = True
        if released:
            await asyncio.sleep(2)  # let BlueZ and PipeWire drop the old card

    async def _move_streams(self, sink: str) -> None:
        rc, out, _ = await run("pactl", "list", "short", "sink-inputs")
        if rc != 0:
            return
        for line in out.splitlines():
            idx = line.split("\t")[0]
            if idx:
                await run("pactl", "move-sink-input", idx, sink)

    async def _wake_tv(self, spk: dict) -> None:
        """CEC: power the TV on, make the Pi the active source, then give the TV time to wake."""
        self.waking = spk["id"]
        try:
            addr = str(spk.get("cec_address", "0"))
            rc, _, err = await run("cec-client", "-s", "-d", "1", stdin=f"on {addr}\n", timeout=20)
            if rc != 0:
                log.warning("CEC power-on failed: %s", err.strip())
            await run("cec-client", "-s", "-d", "1", stdin="as\n", timeout=20)
            await asyncio.sleep(config.HDMI_WAKE_DELAY)
        finally:
            self.waking = None

    async def restore(self) -> None:
        """On startup, re-apply the last destination's sink (does not wake the TV)."""
        if self.active_id:
            try:
                spk = self._get(self.active_id)
                if spk.get("type") == "cast":
                    asyncio.create_task(self._reconnect_cast(spk))  # the speaker may still be booting; do not block startup
                    return
                sink = self._match(spk["sink"], await self._sinks())
                if sink:
                    await run("pactl", "set-default-sink", sink)
            except Exception as e:
                log.warning("could not restore speaker: %s", e)
        await self.refresh_volume()

    # ---- volume -------------------------------------------------------------------------
    async def sync_volume(self, max_age: float = 4.0) -> None:
        """Re-read volume/mute from the system if stale, so changes made outside the app show up."""
        if time.monotonic() - self._vol_checked >= max_age:
            await self.refresh_volume()

    async def refresh_volume(self) -> None:
        self._vol_checked = time.monotonic()
        if self.is_cast:
            if (v := self.cast.volume()) is not None:
                self._volume, self._muted = v
            return
        rc, out, _ = await run("pactl", "get-sink-volume", "@DEFAULT_SINK@")
        if rc == 0 and (m := re.search(r"(\d+)%", out)):
            self._volume = int(m.group(1))
        rc, out, _ = await run("pactl", "get-sink-mute", "@DEFAULT_SINK@")
        if rc == 0:
            self._muted = "yes" in out

    @property
    def volume(self) -> int:
        return self._volume

    @property
    def muted(self) -> bool:
        return self._muted

    async def set_volume(self, level: int) -> None:
        if self.is_cast:
            try:
                await self.cast.set_volume(level)
            except EngineError as e:
                raise AudioError(str(e))
            self._volume = level
            return
        rc, _, err = await run("pactl", "set-sink-volume", "@DEFAULT_SINK@", f"{level}%")
        if rc != 0:
            raise AudioError(f"set-sink-volume failed: {err.strip()}")
        self._volume = level

    async def set_mute(self, muted: bool | None = None) -> bool:
        if self.is_cast:
            muted = not self._muted if muted is None else muted
            try:
                await self.cast.set_muted(muted)
            except EngineError as e:
                raise AudioError(str(e))
            self._muted = muted
            return muted
        arg = "toggle" if muted is None else ("1" if muted else "0")
        rc, _, err = await run("pactl", "set-sink-mute", "@DEFAULT_SINK@", arg)
        if rc != 0:
            raise AudioError(f"set-sink-mute failed: {err.strip()}")
        await self.refresh_volume()
        return self._muted

    async def _reconnect_cast(self, spk: dict) -> None:
        try:
            await self.cast.connect(self._cast_name(spk))
            if host := self.cast.host_of(self._cast_name(spk)):
                streamproxy.lan_clients.add(host)
            await self.refresh_volume()
        except Exception as e:
            log.warning("could not reconnect Cast speaker: %s", e)

    async def _release_cast_bluetooth(self, spk: dict) -> None:
        """A Google Home that is also connected to the Pi over Bluetooth switches to its "Bluetooth Audio" app, which
        ignores Cast playback commands (the load just never starts). So let go of the Bluetooth link first.
        `bluetooth_mac` on the cast entry in speakers.json names that same speaker's Bluetooth address."""
        mac = spk.get("bluetooth_mac")
        if not mac:
            return
        rc, out, _ = await run("bluetoothctl", "info", mac)
        if rc == 0 and "Connected: yes" in out:
            log.info("disconnecting %s from Bluetooth so Cast can play", spk["name"])
            await run("bluetoothctl", "disconnect", mac, timeout=15)
            await asyncio.sleep(3)  # the speaker leaves its Bluetooth Audio app

    async def _free_cast_bluetooth(self) -> None:
        if self.active_id and self.is_cast:
            await self._release_cast_bluetooth(self._get(self.active_id))
