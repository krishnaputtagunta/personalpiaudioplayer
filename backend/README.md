# Pi Player backend

FastAPI service for the Raspberry Pi. See [../docs/spec.md](../docs/spec.md) for the full spec and API
table. Needs a real Pi (mpv, PulseAudio/PipeWire, bluez, CEC); there is no mock mode.

## Layout

```
pi_player/
  main.py       app + lifespan (starts mpv client, scheduler, position saver)
  api.py        all HTTP routes
  player.py     current track, queue, repeat, sleep timer, resume positions; picks the engine for the output
  engines.py    MpvEngine: plays through mpv (Bluetooth, HDMI, wired outputs)
  cast.py       CastEngine: plays on a Google Home / Chromecast (pychromecast); the speaker fetches the audio
  mpv.py        async JSON-IPC client for mpv
  streamproxy.py  chunking proxy for YouTube audio (mpv on localhost, a Cast speaker over the LAN)
  files.py      audio files sent from a phone: save, check, delete by age
  ytdlp.py      search, URL classification, playlist expansion, stream resolution
  audio.py      speakers (bluetooth/hdmi+CEC/wired), volume via pactl
  scheduler.py  time-of-day schedules
  db.py         SQLite (favorites, tags, playlists, schedules)
deploy/         systemd user units, example speakers.json
scripts/smoke_test.sh
```

## Setup on the Pi

```bash
sudo apt install python3-venv mpv ffmpeg bluez pulseaudio pulseaudio-module-bluetooth cec-utils
# (on current Raspberry Pi OS, PipeWire + pipewire-pulse also works; `pactl` is what matters)
# The backend picks up the venv's yt-dlp automatically. A JavaScript runtime for yt-dlp (Deno) is optional and off
# by default, because it slows every play; see PI_PLAYER_YTDLP_ARGS in config.py.

cd ~/projects/pidev/backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt

# speakers: pair/trust each one with bluetoothctl first, then:
pactl list short sinks                      # find the sink names
mkdir -p ~/.config/pi-audio
cp deploy/speakers.example.json ~/.config/pi-audio/speakers.json   # edit macs/sinks

# services (user units, so they share your audio session)
mkdir -p ~/.config/systemd/user
cp deploy/mpv-idle.service deploy/pi-player.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now mpv-idle pi-player
sudo loginctl enable-linger "$USER"         # start at boot without logging in
```

Set the Pi's timezone (`sudo raspi-config` → Localisation) — schedules use local time.

## Try it

```bash
bash scripts/smoke_test.sh                  # http://localhost:8000, plays real audio
journalctl _SYSTEMD_USER_UNIT=pi-player.service -f    # logs
```

Interactive API docs at `http://<pi>:8000/docs`.

## Config (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `PI_PLAYER_DATA` | `~/.config/pi-audio` | holds `player.db` and `speakers.json` |
| `PI_PLAYER_MPV_SOCKET` | `/tmp/mpvsocket` | must match mpv's `--input-ipc-server` |
| `PI_PLAYER_TOKEN` | unset | if set, every `/api` call needs `Authorization: Bearer <token>` (or `?token=`) |
| `PI_PLAYER_FILE_DIR` | `~/.cache/pi-audio/files` | where files sent from a phone are kept |
| `PI_PLAYER_FILE_DAYS` | `7` | days before a sent file is deleted |
| `PI_PLAYER_FILE_MAX_MB` | `500` | largest file accepted |
| `PI_PLAYER_SCHEDULE_CONFLICT` | `interrupt` | `skip` to leave current playback alone when a schedule fires |
| `PI_PLAYER_HDMI_WAKE_DELAY` | `4` | seconds to wait after CEC wake |

## Things to verify first on the Pi (untested)

- **CEC:** run `echo 'on 0' | cec-client -s -d 1` and `echo 'as' | cec-client -s -d 1` by hand; adjust
  `cec_address` in `speakers.json` if your TV isn't logical address 0.
- **Sink names** differ between PulseAudio and PipeWire; `sink` in `speakers.json` matches exactly or by
  prefix, so `bluez_sink.AA_BB_...` will match a `.a2dp_sink` suffix.
- **mpv version:** commands used are `loadfile <url> replace`, `seek`, `stop`, `get/set_property`.
- **yt-dlp** goes stale; `pip install -U yt-dlp` when search/play starts failing.
- Everything is plain HTTP with no auth by default — keep it on your LAN or set `PI_PLAYER_TOKEN`.
