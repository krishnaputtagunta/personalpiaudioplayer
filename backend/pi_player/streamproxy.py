"""Local chunking proxy for YouTube audio streams.

YouTube throttles any single request for more than about 10 MiB down to ~10 KB/s, which is below the rate audio
needs. mpv asks for the whole file in one open-ended request, so long videos play fine for ~10 minutes and then
stutter. yt-dlp's own downloader avoids this by fetching 10 MiB chunks. This proxy does the same for mpv: mpv reads
from http://127.0.0.1:<port>/_stream/<token> (with normal Range/seek support) and we fetch upstream in small chunks.
"""
from __future__ import annotations

import asyncio
import logging
import os
import re
import secrets
import time

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse, Response, StreamingResponse

from . import config
from .errors import StreamRefused

log = logging.getLogger(__name__)

CHUNK = 8 * 1024 * 1024  # comfortably under YouTube's ~10 MiB throttling threshold
MAX_STREAMS = 8
MAX_AGE = 12 * 3600

router = APIRouter()
_streams: dict[str, dict] = {}
lan_clients: set[str] = set()  # Cast speakers allowed to read streams (the port is LAN-facing), set by audio.select
_client: httpx.AsyncClient | None = None


def _http() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=httpx.Timeout(20.0, read=30.0), follow_redirects=True)
    return _client


def _prune() -> None:
    now = time.monotonic()
    for t in [t for t, s in _streams.items() if now - s["at"] > MAX_AGE]:
        del _streams[t]
    while len(_streams) >= MAX_STREAMS:
        del _streams[min(_streams, key=lambda t: _streams[t]["at"])]


async def register(url: str, headers: dict | None = None, base: str | None = None) -> str | None:
    """Return a URL that serves `url` in chunks, or None if it can't be proxied (caller plays `url`).

    `base` is the address the client reaches us on: localhost for mpv (default), the Pi's LAN address for a Cast speaker.

    Raises StreamRefused for a bad URL. Some of the URLs YouTube hands out (about 1 in 5, measured 2026-12-30) serve
    only the first ~1 MiB and answer 403 for the rest, for as long as they live. Retrying the same URL never helps, but
    a newly resolved one usually works. Asking for the last byte tells them apart before anything plays."""
    headers = {k: v for k, v in (headers or {}).items() if k.lower() not in ("range", "accept-encoding")}
    try:
        r = await _http().get(url, headers={**headers, "Range": "bytes=0-0"})
        if r.status_code == 403:
            raise StreamRefused("YouTube refused the audio stream (403)")
    except httpx.HTTPError as e:
        log.warning("stream probe failed, playing direct: %s", e)
        return None
    total = r.headers.get("content-range", "").rpartition("/")[2]
    if r.status_code != 206 or not total.isdigit():
        log.warning("stream does not support ranges (http %s), playing direct", r.status_code)
        return None
    try:
        last = await _http().get(url, headers={**headers, "Range": f"bytes={int(total) - 1}-{int(total) - 1}"})
    except httpx.HTTPError as e:
        log.warning("stream end check failed, using the stream anyway: %s", e)
    else:
        if last.status_code == 403:
            raise StreamRefused("YouTube refused the audio stream (403 past the first part)")
    _prune()
    token = secrets.token_urlsafe(16)
    _streams[token] = {
        "url": url, "headers": headers, "size": int(total), "at": time.monotonic(),
        "mime": r.headers.get("content-type", "application/octet-stream"),
    }
    return f"{base or f'http://127.0.0.1:{config.PORT}'}/_stream/{token}"


def register_file(path: str, mime: str, base: str) -> str:
    """Return a URL that serves a file on the Pi, for a Cast speaker (mpv just opens the file)."""
    _prune()
    token = secrets.token_urlsafe(16)
    _streams[token] = {"path": path, "at": time.monotonic(), "mime": mime}
    return f"{base}/_stream/{token}"


@router.api_route("/_stream/{token}", methods=["GET", "HEAD"])
async def stream(token: str, request: Request):
    if request.client is None or request.client.host not in ("127.0.0.1", "::1", *lan_clients):
        raise HTTPException(403, "not allowed")  # the token is a capability; only mpv and the Cast speaker are clients
    s = _streams.get(token)
    if not s:
        raise HTTPException(404, "unknown stream")
    if "path" in s:
        if not os.path.exists(s["path"]):
            raise HTTPException(404, "the file was deleted")
        return FileResponse(s["path"], media_type=s["mime"])  # handles Range and HEAD itself
    size = s["size"]
    start, end, status = 0, size - 1, 200

    rng = request.headers.get("range")
    if rng:
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", rng.strip())
        if not m or (not m.group(1) and not m.group(2)):
            raise HTTPException(416, "bad range")
        a, b = m.groups()
        if not a:  # suffix range: the last N bytes
            start = max(0, size - int(b))
        else:
            start = int(a)
            end = min(int(b), size - 1) if b else size - 1
        if start > end or start >= size:
            return Response(status_code=416, headers={"Content-Range": f"bytes */{size}"})
        status = 206

    headers = {"Accept-Ranges": "bytes", "Content-Length": str(end - start + 1), "Content-Type": s["mime"]}
    if status == 206:
        headers["Content-Range"] = f"bytes {start}-{end}/{size}"
    if request.method == "HEAD":
        return Response(status_code=status, headers=headers)

    async def body():
        pos, fails = start, 0
        while pos <= end and fails < 3:
            hi = min(pos + CHUNK - 1, end)
            try:
                async with _http().stream("GET", s["url"], headers={**s["headers"], "Range": f"bytes={pos}-{hi}"}) as r:
                    if r.status_code != 206:
                        raise httpx.HTTPError(f"upstream answered {r.status_code}")
                    async for part in r.aiter_bytes(65536):
                        pos += len(part)
                        yield part
            except httpx.HTTPError as e:  # resume from where we got to
                fails += 1
                log.warning("upstream hiccup at byte %s (%s), retry %s", pos, e, fails)
                await asyncio.sleep(0.5 * fails)

    return StreamingResponse(body(), status_code=status, headers=headers)
