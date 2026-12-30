import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import config, services
from .api import router
from .streamproxy import router as stream_router
from .errors import PiPlayerError

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    await services.mpv.start()
    try:
        services.cast.start()  # listen for Cast speakers on the LAN
    except Exception:
        logging.getLogger(__name__).warning("Cast discovery unavailable", exc_info=True)
    tasks = [
        asyncio.create_task(services.player.position_loop()),
        asyncio.create_task(services.scheduler.loop()),
        asyncio.create_task(services.audio.restore()),
        asyncio.create_task(services.player.file_cleanup_loop()),
    ]
    yield
    for t in tasks:
        t.cancel()
    await services.mpv.stop()
    services.cast.stop_discovery()


app = FastAPI(title="Pi Player", lifespan=lifespan)
app.include_router(router, prefix="/api")
app.include_router(stream_router)  # local-only chunking proxy for mpv; outside /api, so no token is needed


log = logging.getLogger("pi_player.api")


@app.exception_handler(PiPlayerError)
async def _handle(request: Request, exc: PiPlayerError):
    log.warning("%s %s -> %s: %s", request.method, request.url.path, exc.status, exc)
    return JSONResponse({"error": str(exc), "message": str(exc)}, status_code=exc.status)


class RevalidatingStatic(StaticFiles):
    """Always revalidate (ETag -> 304) so phones pick up a new UI right after a deploy."""

    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        response.headers["Cache-Control"] = "no-cache"
        return response


if config.STATIC_DIR.is_dir():
    app.mount("/", RevalidatingStatic(directory=config.STATIC_DIR, html=True), name="static")
