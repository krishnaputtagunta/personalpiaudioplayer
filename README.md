# Pi Player

A headless Raspberry Pi that plays YouTube audio on the speaker you choose, controlled from your phone's browser.

One FastAPI service on the Pi owns everything: search, the queue, favorites, schedules and the outputs. The web page
is a thin client of its HTTP API, so every phone sees the same state, and schedules fire with no page open.

![Architecture](docs/architecture.svg)

## What it does

- **Search and play** YouTube (through `yt-dlp`, no API key), or paste a video or playlist link.
- **Outputs:** Bluetooth speakers and headphones, HDMI TV, the 3.5 mm jack, and Google Home / Chromecast over Wi-Fi.
- **Queue** with play next, reorder, repeat and a sleep timer.
- **Favorites** that remember where you stopped, **tags** inside a track, and **clips** (play just a portion).
- **Playlists** and a **Recent** list of the last 20 tracks played.
- **Schedules:** a time, days, duration, output, volume and a sequence of tracks, playlists or searches.
- **Mobile web UI** with built-in help. Plain HTML, CSS and JavaScript, no build step.

An MCP server, so an assistant can drive the player, is planned but not built.

## Set it up

It runs on a Raspberry Pi with `mpv`, PipeWire or PulseAudio, and BlueZ.

```bash
sudo apt install python3-venv mpv ffmpeg bluez cec-utils

git clone https://github.com/krishnaputtagunta/personalpiaudioplayer.git ~/projects/pidev
cd ~/projects/pidev/backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

Then list your speakers in `~/.config/pi-audio/speakers.json` (start from
[speakers.example.json](backend/deploy/speakers.example.json)) and install the two systemd user services. The full
steps and the environment variables are in [backend/README.md](backend/README.md).

Open `http://<your-pi>:8000` on your phone. Add `?mock=1` to try the UI with a fake backend and no sound.

## Before you expose it

The service listens on all network interfaces over plain HTTP, with **no password by default**. Keep it on a network
you trust, or set `PI_PLAYER_TOKEN`. Don't forward the port to the internet.

## Good to know

- The Pi keeps only **one Bluetooth music speaker** connected at a time, so picking another disconnects the first.
- A Google Home that is also connected over Bluetooth ignores Cast playback. Set `bluetooth_mac` on its `cast`
  entry so the player disconnects it first.
- HDMI-CEC TV wake has not worked in testing yet.
- `yt-dlp` goes stale as YouTube changes: if search or play starts failing, upgrade it.

## Documentation

| File | Contents |
|---|---|
| [docs/feature-descriptions.md](docs/feature-descriptions.md) | What each feature does, from a user's point of view |
| [docs/features.md](docs/features.md) | What has been tested, on real hardware or in the mock, and what has not |
| [docs/spec.md](docs/spec.md) | Design and HTTP API |
| [docs/todo.md](docs/todo.md) | Ideas and future work |
| [docs/RESUME.md](docs/RESUME.md) | Handover notes: setup on a new machine, what runs, open items, gotchas |
| [CHANGELOG.md](CHANGELOG.md) | Every change since the start, newest first |
| [CLAUDE.md](CLAUDE.md) | Working rules for developing this with Claude Code |
