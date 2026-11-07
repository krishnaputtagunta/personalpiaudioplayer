"""LAN listener for Cast speakers.

The main API only listens on 127.0.0.1, but a Cast speaker has to fetch its audio from the Pi over the network.
This second, tiny server exposes nothing except the chunking proxy's /_stream/<token>, and streamproxy only answers
the speaker's own address (streamproxy.lan_clients) with a token it was handed.
"""
from __future__ import annotations

import asyncio
import contextlib
import logging

import uvicorn
from fastapi import FastAPI

from . import config, streamproxy

log = logging.getLogger(__name__)

_task: asyncio.Task | None = None
_server: uvicorn.Server | None = None


class _Server(uvicorn.Server):
    @contextlib.contextmanager
    def capture_signals(self):
        yield  # the main server owns SIGINT/SIGTERM


def ensure_started() -> None:
    global _task, _server
    if _task and not _task.done():
        return
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.include_router(streamproxy.router)
    _server = _Server(uvicorn.Config(app, host="0.0.0.0", port=config.CAST_PORT, log_level="warning"))
    _task = asyncio.create_task(_server.serve(), name="cast-server")
    log.info("Cast stream listener on port %s", config.CAST_PORT)


async def stop() -> None:
    if _server:
        _server.should_exit = True
    if _task:
        with contextlib.suppress(Exception):
            await asyncio.wait_for(_task, 5)
