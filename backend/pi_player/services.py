"""Process-wide singletons. Background tasks are started in main.lifespan."""
from . import config
from .audio import Audio
from .cast import CastEngine
from .db import Database
from .engines import MpvEngine
from .mpv import MpvClient
from .player import Player
from .scheduler import Scheduler

db = Database(config.DB_PATH)
mpv = MpvClient(config.MPV_SOCKET)
mpv_engine = MpvEngine(mpv)
cast = CastEngine()
audio = Audio(db, cast)
player = Player(mpv_engine, cast, audio, db)
scheduler = Scheduler(db, player, audio)
