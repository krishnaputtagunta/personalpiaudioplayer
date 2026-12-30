# Resume notes

Read this first when picking up Pi Player in a new session, on any machine. It says where things are, how to work
on them, what is running, and what is still open. It is kept in the repo so it travels with the code. Claude
Code's own memory on one machine does not follow you to another.

Last updated: 2026-12-30, at commit `92fada0`. Update this file when the setup, the open items or the working
rules change (the `pi-deploy` skill says so).

## 1. What this is

A headless Raspberry Pi that plays YouTube audio through the speaker you pick, controlled from a phone browser.
One FastAPI service on the Pi owns everything. The web page is a client of its HTTP API.

- Outputs: Bluetooth speakers and headphones, an HDMI TV, the 3.5 mm jack, and Google Home / Chromecast over Wi-Fi
  (the Cast engine).
- Features: search, queue, favorites with resume points, tags, clips (a portion of a track), playlists, schedules,
  volume, sleep timer, and a Recent list of the last 20 tracks.
- Full feature list: `README.md`. What each feature does: `docs/feature-descriptions.md`. What has been tested:
  `docs/features.md`. Design and API: `docs/spec.md`. Architecture: `docs/architecture.svg`.

## 2. The machines

| Role | Where | Notes |
|---|---|---|
| Development | Any Windows or Linux machine with Git and Claude Code | Edits and commits only. **Never runs Python.** |
| The Pi | Raspberry Pi 4, hostname `kppi1`, Raspberry Pi OS (Debian 13 based) | Runs everything: the service, mpv, Bluetooth, Cast |

The Pi's address is on the home LAN and can change. Use your ssh alias (below), not a raw IP, and check the address
with the router or `ssh pi hostname -I` if it moves.

### Set up the ssh alias on a new machine

In `~/.ssh/config` on the development machine:

```
Host pi
    HostName <pi-ip-or-name>
    User krishna
    IdentityFile ~/.ssh/<your-key>
```

Test it: `ssh -o BatchMode=yes pi 'hostname; uptime'`. The Pi must already trust your key. Nothing in the repo
contains the key or the address.

### Private device details (not in the repo)

The repo is public, so it does not contain Bluetooth addresses, Cast device addresses or the Pi's LAN address
beyond the placeholders here. They live on the Pi:

- `~/.config/pi-audio/speakers.json` on the Pi: the output list (ids, names, sinks, Bluetooth addresses, Cast names).
  Backups sit next to it, named `speakers.json.bak-<tag>-<date>`.
- `~/.config/pi-audio/player.db` on the Pi: favorites, tags, clips, playlists, schedules, history.

To see the current outputs: `ssh pi 'curl -s localhost:8000/api/speakers'`.

## 3. The repo and the two remotes

- Local repo: this folder. Branch `main` only.
- `origin` = `https://github.com/krishnaputtagunta/personalpiaudioplayer.git` (public). Push with
  `git push origin main` when asked. Nothing is pushed automatically.
- `pi` = `ssh://pi/home/krishna/repos/pidev.git`, a bare repo on the Pi. **`git push pi main` is the deploy.** A
  post-receive hook checks `main` out into `~/projects/pidev` on the Pi. Never edit files on the Pi.

Setting up a fresh clone on a new machine:

```bash
git clone https://github.com/krishnaputtagunta/personalpiaudioplayer.git pidev
cd pidev
git remote add pi ssh://pi/home/krishna/repos/pidev.git
```

## 4. Working rules (short form, full rules in `CLAUDE.md`)

- Do not run Python on the development machine. All syntax checks, imports, tests and runs happen on the Pi over
  `ssh`.
- Check the code (no sound): `ssh -o BatchMode=yes pi 'cd ~/projects/pidev/backend && python3 -m compileall -q pi_player && .venv/bin/python -c "import pi_player.main; print(\"import ok\")"'`
- Deploy: commit, then `git push pi main`, then restart: `ssh pi 'systemctl --user restart pi-player'`.
  Do not use `pkill -f uvicorn` over ssh; it matches its own shell.
- Logs (the user journal is empty, so use the system journal):
  `ssh pi 'journalctl _SYSTEMD_USER_UNIT=pi-player.service -b --no-pager | tail -50'`. The journal is not persistent,
  so logs before the last reboot are gone.
- Every change that affects behaviour, config, API, UI or docs gets a `CHANGELOG.md` entry in the same commit
  (`pi-deploy` skill). Commit messages end with the Co-Authored-By line from the harness.
- Keep `docs/features.md` up to date whenever a feature is tested or changed.
- **Ask before:** playing real audio, changing volume or the default output, `sudo` / `apt`, enabling services or
  `loginctl enable-linger`, and creating schedules (they fire for real). Delete every test schedule, playlist,
  favorite, tag or history entry you create, and leave the user's own data alone.
- Keep `*.sh`, `*.service` and `*.py` with LF line endings (see `.gitattributes`).

## 5. What is running on the Pi (as of 2026-12-30)

- `mpv-idle.service` (user unit): mpv with its IPC socket at `/tmp/mpvsocket`.
- `pi-player.service` (user unit): uvicorn on `0.0.0.0:8000`, from `~/projects/pidev/backend/.venv`.
- Linger is enabled, so both start at boot.
- The active output was `cast1` (Kitchen speaker, Cast). The volume was 100% at the last restart. Lower it before
  any playback.
- Unit files: `backend/deploy/` (copy to `~/.config/systemd/user/`, then `systemctl --user daemon-reload`).

Quick health check:

```bash
ssh pi 'systemctl --user is-active pi-player mpv-idle; curl -s localhost:8000/api/now-playing; echo; curl -s localhost:8000/api/speakers'
```

## 6. Architecture in one paragraph

`backend/pi_player/`: `api.py` (HTTP routes), `player.py` (queue, clips, favorites resume, history, and which engine
is in use), `engines.py` (`MpvEngine`, drives mpv over JSON IPC), `cast.py` (`CastEngine`, drives Google Home /
Chromecast with `pychromecast`), `audio.py` (outputs, Bluetooth via `bluetoothctl`, volume via `pactl`, CEC wake),
`streamproxy.py` (a chunking proxy at `/_stream/<token>`, which stops YouTube throttling long videos), `ytdlp.py`
(search and stream URLs, with yt-dlp from the venv), `scheduler.py` (time-of-day schedules, checked every 15 s),
`db.py` (SQLite), `main.py` (app and lifespan). The web UI is `backend/static/` (plain HTML, CSS and JavaScript,
no build). `mock.js` is an in-browser fake of the API, used with `?mock=1`. Keep `mock.js` in step with `api.py`.

Important behaviours to keep in mind:
- The Pi's Bluetooth keeps **one A2DP music speaker** at a time. Selecting a Bluetooth output disconnects the others.
- A Google Home that is also connected over Bluetooth runs its own "Bluetooth Audio" app and ignores Cast. The Cast
  entry's `bluetooth_mac` makes the Pi disconnect it first. Do not remove that.
- YouTube throttles single requests over about 10 MiB. Audio is always read through the chunking proxy (not for live
  streams).
- Cast has no "stop at" setting, so the Pi enforces clip ends itself.
- Switching output mid-track moves playback to the other engine at the same position.
- Schedules set and then restore the volume, unless the user changed it or something else is playing.

## 7. Open items (where to pick up)

Grouped by how urgent they are. Full lists live in `docs/todo.md` and `docs/features.md` (the ⬜ rows).

### Waiting on the user
- **Stray `main.py`** at the repo root prints "v3 from pi". Delete it?
- **License:** the public repo has none. Pick one (for example MIT) or leave it.
- **Repo visibility:** public, and the history shows the Beats headphones' Bluetooth address and the author email. Make
  it private or let me scrub the history.
- **Beats headphones** (`kp beats`) are the most recent output and the Pi keeps them connected. Decide whether they
  stay on the Pi or are released for the phone.
- **Nautica** volume was changed outside the app (it reads 23%, not 43%). Check it when used.

### Just built, not yet tested on real audio
- **Send from iPhone (2026-12-30):** tested on the Pi with a silent instance. Open: the Shortcut itself on an iPhone, a file on a Cast speaker, and a look at the Files tab in a browser.
- **Play history:** a real play should add an entry. Play one track on any output and confirm it appears under
  Favorites → Recent. The UI and API were tested in the mock and on the API.
- **Cast:** schedules to a Cast output are tested. Still open: reconnect after a Pi restart, and pausing or changing
  volume from outside the app ("Hey Google, pause").
- **Cast 502 fix:** the muted repro passed. Re-test a real play on the Kitchen speaker before relying on it.

### Known problems
- **TV wake over CEC** does not work with the LG TV (it never answers on CEC). Parked. The Family Room TV works as a
  Cast output, and waking it from standby is untested.
- **AirPods Pro** pair only as a headset (no music profile). Probably the one-speaker limit. Not retried.
- **Echo Dot** went silent after a reset, likely the speaker itself. Not retried.
- **Intermittent first-play stall** (~25 s "Loading…"): cause found and fixed 2026-12-30, bad YouTube stream URLs (see `docs/features.md`).
- **Pi power and heat:** the Pi has shown under-voltage and throttling flags and runs near 70–75 °C. Use a proper
  5 V / 3 A supply and a heatsink or fan. Check with `vcgencmd get_throttled` and `vcgencmd measure_temp`.
- **No access control:** anyone on the LAN can control the Pi until `PI_PLAYER_TOKEN` is set.
- **Stuck schedule row label:** "Morning tabla" shows "✂ Track" because that track is not a favorite or a clip.
- **Dead Bluetooth output:** a Google Home can show as connected while sending the Pi no audio. Selecting the output
  again fixes it. A watchdog was offered and declined.
- **Log persistence:** the user journal is empty, and the system journal is not persistent. A file log or persistent
  journal needs `sudo` (ask first).

### Ideas (not started; see `docs/todo.md`)
- Party mode (parked until there is a host token).
- MCP server so Claude can drive the player.
- Make-clip shortcut in Now Playing, editing a clip's range, shuffle, Media Session controls, a PWA install, alarm
  fade-in.

## 8. Testing approach

- **No-sound checks** (always safe): compile and import, API calls for search, favorites, tags, playlists, queue,
  schedules (create and delete), history, error paths, and the mock UI in the browser pane.
- **Browser pane:** `preview_start` or `navigate` to `http://<pi-ip>:8000/?mock=1`, then `resize_window` to `mobile`.
  Reset to `desktop` when done. Use `javascript_tool` to click and read state.
- **Real audio:** ask first. Lower the volume, play a short clip (for example 15–30 s with `start` and `end`), check
  the state with `now-playing`, stop, then put the output and volume back as they were.
- **Scripts:** write multi-line test scripts into the scratchpad, copy them with `scp` to `pi:/tmp/`, then run them
  with `ssh pi 'bash /tmp/x.sh'`. Don't pipe long scripts through `ssh` stdin.

## 9. Gotchas hit so far

- `sed` with `#` in the replacement breaks. Use the Edit tool or a different delimiter.
- Perl substitutions over a whole file can silently drop a decorator or a signature. Read the result after editing.
- An `ssh` call that starts a background process must redirect all three stdio streams, or it never returns.
- `pkill -f` over ssh kills its own shell. Use `systemctl --user restart pi-player`.
- Sink names: PipeWire uses underscores in Bluetooth sink names (`bluez_output.<MAC_WITH_UNDERSCORES>.1`), not colons.
- Old Pi test sessions leave an mpv track playing that the app forgets after a restart. Stop mpv with its socket if
  that happens.
- Schedules are checked by the Pi's clock. The web UI's "Next" time uses the phone's clock.
