---
name: pi-deploy
description: Deploy, check, run and debug the Pi Player backend on the Raspberry Pi over ssh. Use for any request to test, run, syntax-check or deploy this project; Python is never run on the Windows host.
---

# Pi deploy and test workflow

The Windows host has no Python and none may be run here (for now). Everything executes on the Pi (`kppi1`)
over ssh. See `CLAUDE.md` for the standing rules.

## Changelog (keep it current)
`CHANGELOG.md` at the repo root is the project history, newest first, grouped by date. Every commit that changes
behaviour, config, the API, the UI or the docs must add an entry to it in the same commit:
- Put it under the commit's date (`date +%F`, or the date the user gives), in the section for that date, creating the
  section if needed, newest date first.
- Use the Keep a Changelog headings: `### Added`, `### Changed`, `### Fixed`, `### Removed`, `### Documentation`.
- One line per change, in plain words, ending with the short commit hash once the commit exists. For a change that
  is part of the same commit, the hash can be left off.
- Do not record secrets, device addresses or other personal details.

## Resume notes (keep current)
`docs/RESUME.md` is the handover for a new session or machine. Update it in the same commit when a change affects:
the setup or the remotes, what runs on the Pi, the working rules, an open item (close it or add it), or a gotcha
worth remembering. Keep private device details (addresses, Bluetooth MACs, the user's email) out of it, because the
repo is public.

## How code gets to the Pi
Two remotes:

- `origin` = `https://github.com/krishnaputtagunta/personalpiaudioplayer.git` (public GitHub). Push with
  `git push origin main` when the user asks for a GitHub push.
- `pi` = the Pi's own git server (below). This is the deploy path.

- Remote `pi` = `ssh://pi/home/krishna/repos/pidev.git` (a **bare** repo on the Pi, deploys on push).
- `pi` is an ssh alias in `~/.ssh/config`: `192.168.4.24`, user `krishna`, key `~/.ssh/id_rsa`.
- `~/repos/pidev.git/hooks/post-receive` runs on every push:
  `git --work-tree=/home/krishna/projects/pidev --git-dir=/home/krishna/repos/pidev.git checkout -f main`
- So **`git push pi main` is the deploy**. `~/projects/pidev` on the Pi is a plain checkout with no `.git`.
  Never edit files there; edit locally, commit, push.
- `checkout -f` only touches tracked files, so untracked `.venv/` and `~/.config/pi-audio/player.db` survive.
- Only `main` is checked out by the hook; commit on `main` (or merge to it) before pushing.

```bash
git add -A && git commit -m "..." && git push pi main
```

## Where things live on the Pi
- Code: `~/projects/pidev/backend`, venv `.venv` (Python 3.13).
- Config/data: `~/.config/pi-audio/` — `speakers.json`, `player.db`.
- Audio is PipeWire (with pulse compat); `pactl` works. Sink names come from `pactl list short sinks`.
- Installed: mpv, yt-dlp, pactl, bluetoothctl. **Not installed: `cec-client`** (needs `sudo apt install cec-utils`).

## Check (safe, no sound)
```bash
ssh -o BatchMode=yes pi 'cd ~/projects/pidev/backend && python3 -m compileall -q pi_player && .venv/bin/python -c "import pi_player.main; print(1)"'
```
After changing `requirements.txt`: `ssh pi 'cd ~/projects/pidev/backend && .venv/bin/pip install -q -r requirements.txt'`.
Importing the app creates `~/.config/pi-audio/player.db` if missing — harmless.

## Run by hand
Redirect **all three** streams or the ssh call never returns:
```bash
ssh pi 'nohup mpv --idle=yes --force-window=no --no-video --no-terminal --ytdl=no --audio-display=no --input-ipc-server=/tmp/mpvsocket </dev/null >/tmp/mpv.log 2>&1 &'
ssh pi 'cd ~/projects/pidev/backend && nohup .venv/bin/uvicorn pi_player.main:app --host 127.0.0.1 --port 8000 </dev/null >/tmp/pi-player.log 2>&1 &'
ssh pi 'tail -5 /tmp/pi-player.log; curl -s localhost:8000/api/now-playing'
```
Code changes need a restart: `ssh pi 'pkill -f "uvicorn pi_player"'` then start again. Stop test servers when done
(`pkill -f "uvicorn pi_player"; pkill mpv`) unless the user wants them left running.

For multi-line test scripts, write the file locally (scratchpad), `scp` it to `pi:/tmp/`, then `ssh pi 'bash /tmp/x.sh'`.

## Test endpoints
`curl localhost:8000/api/...` over ssh; API table in `docs/spec.md`; `backend/scripts/smoke_test.sh` plays real audio.
Safe without sound: search, favorites, tags, playlists, queue edits, repeat, sleep, schedules (CRUD), error paths.

## Ask the user first
- Anything that plays audio, changes volume, or switches the default sink / Bluetooth connection.
- `sudo`, `apt install`, enabling systemd services, `loginctl enable-linger`.
- Creating enabled schedules (they fire for real) — delete every schedule, playlist, favorite and tag created while
  testing, and turn repeat back to `off`.

## Systemd (installed and enabled on the Pi; linger on)
Units are in `backend/deploy/`: copy to `~/.config/systemd/user/`, `systemctl --user daemon-reload`,
`systemctl --user enable --now mpv-idle pi-player`, `sudo loginctl enable-linger krishna`.
Logs then: `journalctl --user -u pi-player -f`. The unit paths point at `~/projects/pidev/backend`.

## Known gaps
Tested on hardware: play/pause/seek/volume/mute, Bluetooth switching, queue next, favorite position saving. Still untested: CEC wake (cec-utils not installed), scheduler firing at its time, auto-advance on natural track end, reboot survival.
After `git push pi main`, restart with `ssh pi "systemctl --user restart pi-player"` (do not use `pkill -f` over ssh: it matches its own shell).

## Testing the web UI (backend/static: index.html, app.css, app.js, mock.js)
- Edit locally, `git push pi main`; FastAPI serves `static/` from disk, so a browser refresh picks it up (no restart).
- Open `http://192.168.4.24:8000/?mock=1` in the built-in browser pane (`preview_start` with that url, then
  `resize_window` preset `mobile`; reset to `desktop` after). `?mock=1` swaps `fetch` for `mock.js`, an in-browser fake of
  the whole API (fresh state on each load, no sound, no Pi data touched). Keep `mock.js` in sync with `api.py`.
- Without `?mock=1` the UI talks to the real backend: reads and searches are fine; play/volume/speaker actions make sound (ask first).
- Fast checks: drive the page with `javascript_tool` (call `.click()` on elements, `await` short sleeps, read `S`, `api(...)`),
  then screenshot at scale 0.5. Take one `screenshot` before any `coordinate` click.
