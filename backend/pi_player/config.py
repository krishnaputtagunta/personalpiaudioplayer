import os
import sys
from pathlib import Path

DATA_DIR = Path(os.environ.get("PI_PLAYER_DATA", Path.home() / ".config" / "pi-audio"))
DB_PATH = DATA_DIR / "player.db"
SPEAKERS_PATH = DATA_DIR / "speakers.json"
STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

MPV_SOCKET = os.environ.get("PI_PLAYER_MPV_SOCKET", "/tmp/mpvsocket")
_VENV_BIN = Path(sys.executable).parent
# Prefer the yt-dlp installed next to this interpreter (the venv); the system one is usually older.
YTDLP = os.environ.get("PI_PLAYER_YTDLP") or (str(_VENV_BIN / "yt-dlp") if (_VENV_BIN / "yt-dlp").exists() else "yt-dlp")
# Extra yt-dlp arguments, none by default. Long-video stalling is fixed by the chunking proxy (streamproxy.py), not
# by yt-dlp's JavaScript step, which adds ~6 s to every play. To turn that step on (YouTube may require it one
# day, and yt-dlp warns "some formats may be missing" without it), `pip install deno` in the venv and set
#   PI_PLAYER_YTDLP_ARGS="--js-runtimes deno:/path/to/.venv/bin/deno"
YTDLP_ARGS = os.environ.get("PI_PLAYER_YTDLP_ARGS", "").split()
# Port the backend listens on; mpv reads streams back from it through the chunking proxy.
PORT = int(os.environ.get("PI_PLAYER_PORT", "8000"))
TOKEN = os.environ.get("PI_PLAYER_TOKEN") or None

# Audio files sent from a phone (files.py): where they are kept, for how many days, and the largest one accepted.
# Not /tmp: on the Pi that is RAM, and it is emptied by a reboot.
FILE_DIR = Path(os.environ.get("PI_PLAYER_FILE_DIR", Path.home() / ".cache" / "pi-audio" / "files"))
FILE_DAYS = float(os.environ.get("PI_PLAYER_FILE_DAYS", "7"))
FILE_MAX_MB = int(os.environ.get("PI_PLAYER_FILE_MAX_MB", "500"))

# What a schedule does when something is already playing: "interrupt" | "skip"
SCHEDULE_CONFLICT = os.environ.get("PI_PLAYER_SCHEDULE_CONFLICT", "interrupt")

# Seconds to wait after the CEC wake before routing audio to the TV
HDMI_WAKE_DELAY = float(os.environ.get("PI_PLAYER_HDMI_WAKE_DELAY", "4"))
# Seconds to wait for a Bluetooth sink to appear after `bluetoothctl connect`
BT_CONNECT_TIMEOUT = float(os.environ.get("PI_PLAYER_BT_TIMEOUT", "10"))
