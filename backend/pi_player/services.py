"""Process-wide singletons. Background tasks are started in main.lifespan."""
from . import config
from .audio import Audio
from .db import Database
from .mpv import MpvClient
from .player import Player
from .scheduler import Scheduler

db = Database(config.DB_PATH)
mpv = MpvClient(config.MPV_SOCKET)
audio = Audio(db)
player = Player(mpv, audio, db)
scheduler = Scheduler(db, player, audio)
