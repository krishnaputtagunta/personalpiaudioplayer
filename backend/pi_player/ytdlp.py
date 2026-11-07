"""yt-dlp wrappers: search, URL classification, playlist expansion, stream resolution."""
from __future__ import annotations

import asyncio
import json
import re
from urllib.parse import parse_qs, urlparse

from . import config
from .errors import YtdlpError

_YT_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"}
_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")


def thumb(video_id: str) -> str:
    return f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"


def to_track(d: dict) -> dict:
    vid = d["id"]
    return {
        "id": vid,
        "title": d.get("title") or "",
        "channel": d.get("channel") or d.get("uploader") or "",
        "duration": d.get("duration"),
        "thumbnail": thumb(vid),
    }


async def _run(*args: str, timeout: float = 45) -> str:
    try:
        proc = await asyncio.create_subprocess_exec(
            config.YTDLP, "--no-warnings", *config.YTDLP_ARGS, *args,
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
        )
    except FileNotFoundError:
        raise YtdlpError(f"{config.YTDLP} not found; pip install yt-dlp")
    try:
        out, err = await asyncio.wait_for(proc.communicate(), timeout)
    except asyncio.TimeoutError:
        proc.kill()
        raise YtdlpError("yt-dlp timed out")
    if proc.returncode != 0:
        raise YtdlpError(err.decode(errors="replace").strip().splitlines()[-1] if err else "yt-dlp failed")
    return out.decode()


def classify(q: str) -> tuple[str, str]:
    """Return (kind, value): ("video", id) | ("playlist", url) | ("search", query)."""
    q = q.strip()
    if q.startswith(("http://", "https://")):
        u = urlparse(q)
        host = (u.hostname or "").lower()
        if host in _YT_HOSTS:
            qs = parse_qs(u.query)
            if host == "youtu.be":
                vid = u.path.strip("/")
                if _ID_RE.match(vid):
                    return "video", vid
            if "v" in qs and _ID_RE.match(qs["v"][0]):
                return "video", qs["v"][0]
            if u.path.rstrip("/") == "/playlist" and "list" in qs:
                return "playlist", f"https://www.youtube.com/playlist?list={qs['list'][0]}"
            m = re.match(r"^/(?:shorts|embed|live)/([A-Za-z0-9_-]{11})", u.path)
            if m:
                return "video", m.group(1)
    return "search", q


async def search(query: str, limit: int = 10) -> list[dict]:
    out = await _run(f"ytsearch{limit}:{query}", "--flat-playlist", "-j")
    return [to_track(json.loads(line)) for line in out.splitlines() if line.strip()]


async def video_info(video_id: str) -> dict:
    meta, _, _ = await resolve_stream(video_id)
    return meta


async def resolve_stream(video_id: str, fmt: str = "bestaudio/best") -> tuple[dict, str, dict]:
    """Return (track metadata, direct audio stream URL, stream info). The URL expires, so never store it."""
    out = await _run(
        "-j", "--no-playlist", "-f", fmt,
        f"https://www.youtube.com/watch?v={video_id}",
    )
    d = json.loads(out)
    if not d.get("url"):
        raise YtdlpError("no playable stream found")
    info = {"protocol": d.get("protocol") or "", "live": bool(d.get("is_live")), "headers": d.get("http_headers") or {},
            "ext": d.get("ext") or ""}
    return to_track(d), d["url"], info


async def expand_playlist(url: str, limit: int = 200) -> tuple[str, list[dict]]:
    out = await _run("--flat-playlist", "-J", "--playlist-end", str(limit), url, timeout=90)
    d = json.loads(out)
    tracks = [to_track(e) for e in d.get("entries") or [] if e and e.get("id")]
    return d.get("title") or "Imported playlist", tracks
