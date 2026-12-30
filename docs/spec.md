# Pi Player — Spec

A headless Raspberry Pi that plays YouTube audio on a chosen output (Bluetooth speaker, HDMI TV, wired
speaker). Controlled from a mobile web UI and from an MCP server (so Claude can drive it). Origin: a
mobile chat design session, captured here.

## Architecture

One backend service on the Pi owns all logic. The web UI and MCP server are thin clients of the same HTTP
API, so YouTube/audio/scheduling logic exists once and clients never disagree on state.

- **Playback engines:** `Player` talks to one engine at a time, chosen by the active output (`engines.py`, `cast.py`).
  - *mpv engine* (Bluetooth, HDMI, wired): `mpv --idle --no-video --input-ipc-server=/tmp/mpvsocket`, controlled over JSON IPC, output through PipeWire.
  - *Cast engine* (Google Home / Chromecast): `pychromecast` tells the speaker to play a URL on the Pi; the speaker fetches it over the LAN through the stream proxy. Pause, seek and volume are Cast commands; a clip's end is enforced by the Pi.
  - Switching between them mid-track carries on from the same position (`Player.follow_output`); starting a track stops the other engine.
- **Stream resolution / search:** `yt-dlp` (search by scraping, no API key). Stream URLs are resolved at
  play time, never cached (they expire).
- **Outputs:** PulseAudio/PipeWire sinks (Bluetooth, HDMI, wired) or a Cast speaker, one active destination at a time.
- **Backend:** Python, FastAPI. Persistence in SQLite on the Pi (not in the browser).
- **Scheduler:** runs inside the backend, independent of any client being open.
- **Clients:** mobile-first web UI (plain HTML/JS, served by FastAPI); MCP server wrapping the API.

## Features

### Playback
- Search YouTube; results show thumbnail, title, channel, duration.
- Paste a YouTube URL in the search box: a video URL resolves to one result; a playlist URL imports as a
  new named playlist.
- Play / pause / resume / stop, seek (absolute and relative ±10s), now-playing (title, position, duration).
- Volume and mute (`pactl` on the active sink).
- Repeat: off → one → queue.
- Sleep timer: hard stop after N minutes.

### Queue
- Add to end ("Add to queue") or front ("Play next"); remove; reorder; jump to an item.
- Auto-advances when a track ends naturally.
- "Save as playlist" from the queue.

### Favorites
- Star a track. Favorites remember a resume position (saved every ~5s while playing, and on
  pause/stop/seek; cleared when the track finishes naturally).
- Playing a favorite with a saved position offers **Resume** or **Start over** (client decision; the API
  takes `start`).
- **Tags:** per-track `(position, description)` bookmarks. Can be added without playing the track
  (manual `m:ss` entry, validated against duration). Tapping a tag plays the track from that point.
- Tags are keyed by video id, shared across search results, favorites and the deck.

### History
- The last 20 tracks that started playing, each once: playing a track again moves it to the top (no duplicates). A clip counts as its track. Stored in SQLite, so it survives restarts.
- `GET /history?limit=` (newest first, with `played_at` in UTC), `DELETE /history` clears it. The web UI shows it under Favorites → Recent.

### Files sent from a phone
- `POST /files?play=now|next|last|no` takes a form file field or the bare file as the body. The reply's `message` is meant for the sender. `GET /files` lists them, `DELETE /files/{id}` removes one.
- Stored as `<track id>.<ext>` in `~/.cache/pi-audio/files` (not `/tmp`, which is RAM on the Pi). The id starts with `file_`; title and duration are a normal `tracks` row, so queue, history, tags and Cast work unchanged.
- `ffprobe` decides the type from the content, with an allow-list of audio formats. Playlist formats are refused because they can point at other files or addresses. Largest file 500 MB.
- Age is the arrival time. An hourly task deletes files older than `PI_PLAYER_FILE_DAYS` (7), and everything that refers to them, except the one playing.
- mpv opens the file directly; a Cast speaker fetches it from `/_stream/<token>`.

### Playlists
- Named, ordered, editable (add / remove / reorder) after saving. No per-track resume state.
- Playing a playlist replaces the queue and starts track 1.
- "Add to playlist" from any search result or favorite.

### Destinations
- Types: `bluetooth`, `hdmi`, `wired`, `cast`. Friendly names map to sink names (or, for `cast`, a Cast device name) in `speakers.json` on the Pi.
- Switching moves any live stream to the new sink without restarting playback.
- **HDMI:** before routing audio, send a CEC power-on and active-source (input switch) command, wait for
  the TV, then set the HDMI sink as default.
- **Cast:** no sink and no Bluetooth link; the speaker is found over mDNS and reads audio from the Pi's stream proxy (only the speaker's own address is allowed). Volume and mute set the speaker's own volume.
- Bluetooth: this Pi keeps only one A2DP speaker connected at a time, so selecting one disconnects the others.
- One active destination at a time. (Combined multi-speaker sink is a possible later addition.)

### Schedules
- A schedule = time of day (`HH:MM`, Pi local time) + days of week + total duration + destination +
  an **ordered sequence of items**. Each item is one of:
  - `track` — a specific video id,
  - `playlist` — a saved playlist (expanded in order),
  - `search` — a query, searched fresh at fire time, top result played (never cache the resolved id).
- At fire time: switch/wake destination → resolve items → fill queue and play → **hard stop** when the
  duration elapses.
- Days are `0=Monday … 6=Sunday` (Python `weekday()`).
- **Open decision:** if something is already playing when a schedule fires — `interrupt` (default) or
  `skip`. Configurable via `PI_PLAYER_SCHEDULE_CONFLICT`. "Interrupt then resume the previous track" is
  not implemented.

## HTTP API (all under `/api`)

| Area | Routes |
|---|---|
| Search | `GET /search?q=&limit=` (query, video URL, or playlist URL), `POST /playlists/import` |
| Transport | `POST /play/{id}?start=`, `/pause`, `/resume`, `/stop`, `/next`, `/seek/{pos}`, `/seek-relative/{delta}`, `GET /now-playing` |
| Queue | `GET /queue`, `POST /queue` `{track,next}`, `DELETE /queue/{i}`, `POST /queue/move`, `/queue/clear`, `/queue/play/{i}`, `/queue/save-as-playlist` |
| Modes | `POST /repeat`, `GET/POST /volume`, `POST /mute`, `POST/DELETE /sleep` |
| Speakers | `GET /speakers`, `POST /speakers/{id}` |
| Favorites | `GET /favorites`, `PUT/DELETE /favorites/{id}`, `POST /favorites/{id}/position` |
| History | `GET /history?limit=`, `DELETE /history` |
| Files | `GET /files`, `POST /files?play=`, `DELETE /files/{id}` |
| Tags | `GET/POST /tracks/{id}/tags`, `DELETE /tags/{tag_id}` |
| Playlists | `GET/POST /playlists`, `GET/PATCH/DELETE /playlists/{id}`, `PUT /playlists/{id}/tracks`, `POST /playlists/{id}/tracks`, `POST /playlists/{id}/play` |
| Schedules | `GET/POST /schedules`, `PUT/DELETE /schedules/{id}`, `POST /schedules/{id}/run` |

Optional bearer token via `PI_PLAYER_TOKEN`.

## Not built yet
- MCP server.
- Queue persistence across Pi reboot, shuffle, offline cache, multiple profiles, history, combined sinks.

Architecture diagram: [architecture.svg](architecture.svg).
