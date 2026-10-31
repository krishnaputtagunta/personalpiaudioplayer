"""Check the chunking proxy against a real YouTube stream, without playing any audio.

Run on the Pi from backend/:  .venv/bin/python scripts/stream_check.py [video_id]
Prints how fast we can read big ranges through the proxy (raw big requests are throttled to ~10 KB/s).
"""
import asyncio
import sys
import time

import httpx
from fastapi import FastAPI

sys.path.insert(0, ".")
from pi_player import streamproxy, ytdlp  # noqa: E402

VIDEO = sys.argv[1] if len(sys.argv) > 1 else "1ZYbU82GVz4"  # a ~3 hour video (170 MB of audio)


async def read_range(client: httpx.AsyncClient, url: str, a: int, b: int, limit: float = 40.0) -> None:
    t0, got = time.monotonic(), 0
    try:
        async with client.stream("GET", url, headers={"Range": f"bytes={a}-{b}"}, timeout=limit) as r:
            async for part in r.aiter_bytes(65536):
                got += len(part)
                if time.monotonic() - t0 > limit:
                    break
        status = r.status_code
    except httpx.HTTPError as e:
        status = f"error {e}"
    dt = max(time.monotonic() - t0, 1e-6)
    print(f"  bytes={a}-{b}: http {status}, got {got / 1e6:.1f} MB in {dt:.1f}s = {got / dt / 1e6:.2f} MB/s"
          f" (audio needs ~0.02 MB/s)")


async def main() -> None:
    meta, url, info = await ytdlp.resolve_stream(VIDEO)
    print(f"{meta['title'][:60]} | protocol={info['protocol']} live={info['live']}")
    local = await streamproxy.register(url, info["headers"])
    print("proxied URL:", local)
    if not local:
        return
    app = FastAPI()
    app.include_router(streamproxy.router)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1") as c:
        path = "/" + local.split("/", 3)[3]
        print("through the proxy:")
        await read_range(c, path, 0, 25_000_000)            # a 25 MB read: throttled to ~10 KB/s when done directly
        await read_range(c, path, 60_000_000, 85_000_000)   # a seek far into the file
        print("direct, for comparison (same 25 MB read, 10 s cap):")
        await read_range(httpx.AsyncClient(), url, 0, 25_000_000, limit=10)


asyncio.run(main())
