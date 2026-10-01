import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import config, services
from .api import router
from .errors import PiPlayerError

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    await services.mpv.start()
    tasks = [
        asyncio.create_task(services.player.position_loop()),
        asyncio.create_task(services.scheduler.loop()),
        asyncio.create_task(services.audio.restore()),
    ]
    yield
    for t in tasks:
        t.cancel()
    await services.mpv.stop()


app = FastAPI(title="Pi Player", lifespan=lifespan)
app.include_router(router, prefix="/api")


@app.exception_handler(PiPlayerError)
async def _handle(_: Request, exc: PiPlayerError):
    return JSONResponse({"error": str(exc)}, status_code=exc.status)


if config.STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=config.STATIC_DIR, html=True), name="static")
