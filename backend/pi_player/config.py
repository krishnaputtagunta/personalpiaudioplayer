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
# Extra yt-dlp arguments. By default, enable the Deno that `pip install deno` puts in the venv: yt-dlp needs a
# JavaScript runtime to solve YouTube's challenges.
_DENO = _VENV_BIN / "deno"
YTDLP_ARGS = (os.environ["PI_PLAYER_YTDLP_ARGS"].split() if "PI_PLAYER_YTDLP_ARGS" in os.environ
              else (["--js-runtimes", f"deno:{_DENO}"] if _DENO.exists() else []))
# Port the backend listens on; mpv reads streams back from it through the chunking proxy.
PORT = int(os.environ.get("PI_PLAYER_PORT", "8000"))
TOKEN = os.environ.get("PI_PLAYER_TOKEN") or None

# What a schedule does when something is already playing: "interrupt" | "skip"
SCHEDULE_CONFLICT = os.environ.get("PI_PLAYER_SCHEDULE_CONFLICT", "interrupt")

# Seconds to wait after the CEC wake before routing audio to the TV
HDMI_WAKE_DELAY = float(os.environ.get("PI_PLAYER_HDMI_WAKE_DELAY", "4"))
# Seconds to wait for a Bluetooth sink to appear after `bluetoothctl connect`
BT_CONNECT_TIMEOUT = float(os.environ.get("PI_PLAYER_BT_TIMEOUT", "10"))
