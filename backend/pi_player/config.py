import os
from pathlib import Path

DATA_DIR = Path(os.environ.get("PI_PLAYER_DATA", Path.home() / ".config" / "pi-audio"))
DB_PATH = DATA_DIR / "player.db"
SPEAKERS_PATH = DATA_DIR / "speakers.json"
STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

MPV_SOCKET = os.environ.get("PI_PLAYER_MPV_SOCKET", "/tmp/mpvsocket")
YTDLP = os.environ.get("PI_PLAYER_YTDLP", "yt-dlp")
TOKEN = os.environ.get("PI_PLAYER_TOKEN") or None

# What a schedule does when something is already playing: "interrupt" | "skip"
SCHEDULE_CONFLICT = os.environ.get("PI_PLAYER_SCHEDULE_CONFLICT", "interrupt")

# Seconds to wait after the CEC wake before routing audio to the TV
HDMI_WAKE_DELAY = float(os.environ.get("PI_PLAYER_HDMI_WAKE_DELAY", "4"))
# Seconds to wait for a Bluetooth sink to appear after `bluetoothctl connect`
BT_CONNECT_TIMEOUT = float(os.environ.get("PI_PLAYER_BT_TIMEOUT", "10"))
