# Changelog

All notable changes to Pi Player, newest first. Dates are when the change was committed. Hashes refer to commits on
`main`. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), grouped by date instead of version,
because the project has no releases yet.

Maintained by the rule in `.claude/skills/pi-deploy/SKILL.md`: every commit that changes behaviour, config or docs
adds an entry here under the commit's date.

## 2026-12-30

### Added
- **Send an audio file from the iPhone share sheet** (for example a podcast from WhatsApp). An Apple Shortcut posts it to
  the new `POST /api/files`; the Pi saves it, plays it on the current output and lists it under **Favorites → Files**.
  `?play=next`, `last` or `no` queues or just saves it. Setup steps are in the Help tab.
- Sent files are **deleted 7 days after they arrive** (checked hourly; `PI_PLAYER_FILE_DAYS`), along with their
  favorites, tags, history and playlist entries. The file that is playing is kept until the next check.
- New dependency: `python-multipart`.

### Fixed
- Changing output while a track was **paused** started it again on the new output. The paused state now carries over,
  so the track stays paused. A track you stopped was never affected, because stopping clears it.
- **Some plays failed or sat on "Loading…" for 25 s (HTTP 403).** Some of the stream URLs YouTube gives out (3 of 14
  when measured) serve only the first ~1 MiB and refuse the rest for good. The player now checks the end of the stream
  before playing and gets a new URL if it is refused, up to 4 times.
- A paused track carried to a new output loads playing and is paused once it is ready. Output is muted during
  that load and its previous mute state is restored afterwards, so there is no audible start. On mpv this is mpv's
  own mute; on Cast it is the speaker's mute.

### Added
- Project `README.md` with the feature list, setup, a warning about the default lack of a password, and links to the
  docs (`7cdc73f`).

### Changed
- `backend/README.md`: the Deno note now says it is optional and off by default. The log command now reads the system
  journal (`7cdc73f`).

## 2026-12-23

### Added
- **Play history.** The last 20 distinct tracks played, newest first. Playing a track again moves it to the top
  instead of duplicating it. Stored in a `history` table; `GET /api/history?limit=` and `DELETE /api/history` (`57c64b2`).
- **Favorites → Recent** tab in the web UI, showing "5 min ago" for each track, with Clear history behind a confirm
  sheet (`d5c1828`).
- Play history in the Help page and in the `?mock=1` demo (`d5c1828`).

### Documentation
- Play history in `spec.md`, `feature-descriptions.md` and `features.md` (`a28585b`).

## 2026-11-22

### Fixed
- **KP Beats Headphone could not be selected.** Its `sink` in `speakers.json` used colons, but PipeWire names
  Bluetooth sinks with underscores, so the app reported `409 … not available`. Fixed in the Pi's config, not in code
  (`debd807`).

## 2026-11-12

### Fixed
- **Google Cast plays failed with 502.** The Google Home was also connected over Bluetooth, and in that state it runs a
  "Bluetooth Audio" app that ignores Cast commands. Selecting a Cast output now disconnects that speaker's Bluetooth
  link first, using the new `bluetooth_mac` field, and the media receiver is launched when another app is running
  (`304682a`, `7380e89`).

### Added
- Error text is logged for every failed request (`pi_player.api`). The Cast engine logs media status changes, load
  failures and connection changes (`ff948f5`).

## 2026-11-09

### Added
- **Cast to the Family Room TV** (Chromecast) as a second Cast output. Tested on the Pi: play, pause, resume, volume
  and clip end (`abb6c53`).

## 2026-11-07

### Added
- **Google Cast output.** A `cast` output type: the Pi tells a Google Home or Chromecast to fetch the audio from the Pi
  over Wi-Fi, through the chunking proxy. Pause, seek, skip and volume are Cast commands. Clip ends are enforced by the
  Pi (`157ff7c`, `2b14059`).
- **Engine layer.** `engines.py` (mpv) and `cast.py` (Cast) sit behind `Player`. Switching output mid-track carries on
  from the same position (`157ff7c`, `fcee442`).
- Schedules to a Cast output tested on the Pi: the output switched, the volume was set, the clip played and the
  schedule closed on time (`2120027`).

### Fixed
- **One Bluetooth music speaker at a time.** Picking a Bluetooth speaker now disconnects the others first. This Pi's
  BlueZ keeps only one A2DP connection, so a second speaker got "Unable to select SEP" (`bd88858`).
- An mpv track could keep playing after a service restart while Cast also played. Starting a track or switching output
  now stops the other engine (`db9733f`).
- Cast calls raised raw pychromecast errors (for example, stopping when nothing played). They now become normal engine
  errors (`fe040b5`).
- A lost `@staticmethod` broke the Cast mid-play carry-over (`321b8e5`).

### Documentation
- Architecture diagram (`b3c2c60`) updated for the Cast engine (`24f4246`).
- Cast status in `features.md`; mid-play switch tested (`e626735`, `fcee442`).
- Todo: detect a connected Bluetooth output with no audio sink (`904c62f`).

## 2026-10-31

### Added
- Architecture diagram as an SVG (`b3c2c60`).

## 2026-10-30

### Added
- **Schedule target volume.** A schedule can set a volume before it plays, and the volume is restored when it ends.
  Shown in the editor and on the schedule list (`ae5f481`, `935f65a`).

### Fixed
- **Long YouTube videos stuttered.** YouTube throttles any single request over about 10 MiB. A local chunking proxy
  now fetches the audio in 8 MiB pieces (`caa6523`).
- The optional JavaScript runtime (Deno) was removed from the default setup. It added about 6 s per play, and the
  proxy alone fixes the stutter. It stays available through `PI_PLAYER_YTDLP_ARGS` (`7c1e345`, `8d65c36`).

## 2026-10-01

### Added
- **Clips.** A tag with an end time is a clip. Clips play only their portion, and are listed under Favorites → Clips.
  Clips can go in the queue, playlists and schedules (`3a84eb2`, `3f580c1`, `80cdbdd`).
- **Schedule items with a start and end**, to skip an intro or play a portion. The schedule editor was redesigned with
  presets, duration chips, output pills and item editing (`7eca89c`, `a4a7044`).
- **Queue button** in the mini player, and an "Up next" bar (`f3b62f3`).
- **Help tab** with visual guides, including sections for clips and the queue (`0776c0f`, `d4c738d`).
- Feature status table (`93c0125`), feature descriptions (`1f29a8f`), and a todo list (`d45e581`).
- **Volume button and sheet**, which reads the real system volume (`f8e106d`, `6fb5826`).

### Fixed
- The UI refreshes its lists after a "no such …" error and when the tab becomes visible again (`312e6a8`).
- Run now reports errors instead of failing silently (`7eca89c`).

## 2026-09-30

### Added
- **Backend skeleton:** FastAPI with the spec (`ade8ec5`), SQLite persistence, and mpv control over JSON IPC.
- **Web UI** for mobile, with an in-browser mock API (`?mock=1`) so it can be tested without a Pi or sound (`2e932fb`).
- **Project rules** in `CLAUDE.md`: no Python on the Windows host, and all checks run on the Pi over ssh (`a1dcfc6`,
  `942680a`).
- **`pi-deploy` skill** covering deploy, checks and testing (`499f62b`, `f9132b1`).
- `.gitignore` (`7aa1335`).
- `main.py`, a placeholder that prints "v3 from pi". It is still in the repo (`a5eab17`, `e8e5740`, `590ff17`).

### Fixed
- Volume is read from the system at startup, even with no saved speaker (`edfc42d`).
- UI: header overflow on narrow screens (`ef7c540`), per-track accent colour (`0c27489`), a right-click menu that
  swallowed the next click (`c02113e`), icon and label wrapping in buttons (`b4f2eb2`), and a guard around `vibrate`
  (`f143ee4`).
- Served static files now send `Cache-Control: no-cache`, so a deploy shows up at once (`ccace4f`).
- `GET /volume` always reads the live system volume (`6fb5826`).

## Setup commits (2026-09-30)

- `10ab041` Initial commit.
