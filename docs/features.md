# Feature & test status

Last updated: 2026-10-01. **Keep this file current:** when you test or change something, update its row in the same commit.

Legend: ✅ tested and working · ⬜ not tested yet · ❌ tested, not working · – not applicable

Columns:
- **Pi API** — the backend endpoint exercised on the real Pi (curl over ssh), with real mpv/PipeWire where relevant.
- **UI mock** — the web UI against the in-browser fake API (`?mock=1`, no sound).
- **UI real** — the web UI against the real backend on the Pi, in the browser pane.

"Real" playback was only ever tested on the Kitchen Bluetooth speaker.

## Search & import
| Feature | Pi API | UI mock | UI real | Notes |
|---|---|---|---|---|
| Text search (yt-dlp) | ✅ | ✅ | ✅ | Thumbnails load in result rows |
| Paste video URL → one result | ✅ | ✅ | ✅ | `youtu.be/...?si=` share link resolved, played and showed real artwork |
| Paste playlist URL → banner | ⬜ | ✅ | ⬜ | Real `expand_playlist` untested |
| Import playlist as new playlist | ⬜ | ✅ | ⬜ | |

## Playback
| Feature | Pi API | UI mock | UI real | Notes |
|---|---|---|---|---|
| Play a track | ✅ | ✅ | ✅ | |
| Pause / resume | ✅ | ✅ | ✅ | |
| Stop | ✅ | ✅ | ✅ | |
| Seek (absolute) | ✅ | ✅ | ⬜ | |
| Seek ±10 s | ✅ | ✅ | ✅ | |
| Drag / tap the progress bar to seek | – | ⬜ | ⬜ | Only the buttons were tested, not the pointer drag |
| Next | ✅ | ✅ | ✅ | |
| Now-playing state (title, position, duration) | ✅ | ✅ | ✅ | |
| Auto-advance when a track ends naturally | ✅ | ✅ | ⬜ | Verified on the Pi through clip ends (mpv `eof`): the queued item started by itself. A full-length track end is still untested |
| Play from a start offset (`start=`) | ✅ | ✅ | ✅ | Via favorite Resume |
| Long videos play without stalling (chunking proxy: YouTube throttles single requests over ~10 MiB) | ✅ | – | ⬜ | Real Pi: 3-hour video started at 25:00 advanced 1.0× for 30 s; a 25 MB read takes 1.7 s through the proxy vs 0.01 MB/s direct. Fixes the "plays, stops, plays" on long videos |
| yt-dlp starts a play in ~4 s (no JavaScript runtime) | ✅ | – | ⬜ | Deno was removed: it added ~5 s per play and the chunking proxy alone fixes long videos. yt-dlp warns "some formats may be missing" without a JS runtime; re-enable by `pip install deno` + `PI_PLAYER_YTDLP_ARGS` if YouTube starts requiring it |

## Volume, repeat, sleep
| Feature | Pi API | UI mock | UI real | Notes |
|---|---|---|---|---|
| Volume set | ✅ | ✅ | ✅ | `pactl` on the default sink |
| Mute / unmute | ✅ | ✅ | ✅ | |
| Volume stays in sync with changes made outside the app | ✅ | – | ⬜ | Backend re-reads the system volume every few seconds and on `GET /volume`; verified by changing it with `pactl` |
| Volume button (top bar) + sheet: slider, ±5, presets, mute | ✅ | ✅ | ✅ | Real: slider, −5, preset and mute while audio played; system sink level and mute confirmed with `pactl` |
| Repeat mode switch (off / one / queue) | ✅ | ✅ | ✅ | |
| Repeat one / queue actually repeating | ⬜ | ✅ | ⬜ | Needs a natural track end |
| Sleep timer set / cancel | ✅ | ✅ | ✅ | |
| Sleep timer stops playback when it fires | ⬜ | ✅ | ⬜ | |

## Queue
| Feature | Pi API | UI mock | UI real | Notes |
|---|---|---|---|---|
| Add to queue / Play next | ✅ | ✅ | ✅ | Menu → Add to queue tested on real |
| Queue button on the mini-player (count badge) and "Up next" bar when only the queue has tracks (tap to view, ▶ to play) | – | ✅ | ⬜ | Added after the queue was hard to find |
| Reorder / remove / clear | ✅ | ✅ | ⬜ | |
| Jump to a queued item | ⬜ | ✅ | ⬜ | |
| Save queue as playlist | ⬜ | ✅ | ⬜ | |

## Favorites & tags
| Feature | Pi API | UI mock | UI real | Notes |
|---|---|---|---|---|
| Add / remove favorite | ✅ | ✅ | ✅ | |
| Resume position saved while playing | ✅ | ✅ | ✅ | Backend saves every ~5 s |
| Resume / Start over choice | – | ✅ | ✅ | |
| Resume point cleared when a track finishes | ⬜ | – | ⬜ | |
| Add tag (current position or typed `m:ss`) | ✅ | ✅ | ✅ | |
| Tag past the end of the track rejected | ✅ | ✅ | ⬜ | |
| Delete tag | ✅ | ✅ | ⬜ | |
| Tap a tag to play from that point | ⬜ | ✅ | ⬜ | |
| Tag a favorite without playing it | ⬜ | ✅ | ⬜ | |

## Play history (built 2026-12-23)
The last 20 tracks played, each once (replaying moves it to the top). Favorites → Recent.

| Feature | Pi API | UI mock | UI real | Notes |
|---|---|---|---|---|
| Table, newest first, no duplicates, capped at 20 | ✅ | ✅ | – | DB logic tested on the Pi with a temp database: 25 plays kept 20, replaying a track moved it to the top once, `limit` and clear worked |
| `GET /history`, `DELETE /history` | ✅ | ✅ | – | Pi: empty list, clear returned 200 |
| Recent tab: list with "5 min ago", tap to play, star, menu | – | ✅ | ⬜ | Mock in the browser pane at phone width: new plays move to the top, a replay stays one row, a search result appears too |
| Clear history (confirm sheet) | ✅ | ✅ | ⬜ | |
| A real play is recorded (`Player._play_locked`) | ⬜ | – | ⬜ | One line after the engine loads; not yet seen on a real play (needs sound) |

## Clips (portions of a track)
A clip is a tag with an end time. Design: [design-clips.md](design-clips.md).

| Feature | Pi API | UI mock | UI real | Notes |
|---|---|---|---|---|
| **Creating** | | | | |
| Add a tag with an end time (clip) | ✅ | ✅ | ✅ | Rejected when end ≤ start or past the track length |
| Create from the tag sheet without playing the track (typed times) | ✅ | ✅ | ✅ | Opened from the long-press menu on a search result |
| Quick lengths (+15 s / +30 s / +1 min / +5 min) | – | ✅ | ✅ | |
| "Now" buttons fill the current time | – | ✅ | ⬜ | Only shown for the track that is playing |
| Bad input rejected (end before start, non-time text) | ✅ | ✅ | ⬜ | |
| Existing databases upgrade in place (new columns) | ✅ | – | – | Verified by restarting the service on the Pi's existing DB |
| **Finding and managing** | | | | |
| List all clips (`GET /clips`, Favorites → Clips) | ✅ | ✅ | ✅ | |
| Clip menu: Play clip / Play next / Add to queue / Add to playlist / Edit tags / Delete | – | ✅ | ⬜ | "Add to playlist…" also used on the real page |
| Delete a clip (its tag) | ✅ | ⬜ | ⬜ | API delete used for cleanup; the menu's Delete button not clicked |
| Edit a clip's range in place | – | – | – | Not built (add/delete only); see todo |
| **Playing** | | | | |
| Play a clip (stops at its end) | ✅ | ✅ | ✅ | mpv `end`; ends like a short track |
| Clip end moves on to the next queued item | ✅ | ✅ | ⬜ | |
| Normal play afterwards has no leftover end | ✅ | – | – | |
| Now Playing: "Clip m:ss–m:ss" note, Play full track, range chips, scrub-bar bands | – | ✅ | ⬜ | |
| Resume position not saved or cleared for clips | ⬜ | – | ⬜ | By design; not specifically tested |
| **Using clips elsewhere** | | | | |
| In the queue (shows its range, plays as a clip) | ✅ | ✅ | ⬜ | Queue accepts `start`/`end` |
| Repeat one / repeat queue replays a clip as a clip | ⬜ | ✅ | ⬜ | |
| In playlists (entries carry start/end; reorder keeps ranges; save-queue keeps the playing clip) | ✅ | ✅ | ✅ | Three clips played in order on the Pi |
| In schedules: Clip item (range filled in) and start/end on Search/Favorite items | ✅ | ✅ | ✅ | Real: clip 0:30–0:33, then an item started at 0:20 |
| Help tab has a Clips section | – | ✅ | ⬜ | |

## Playlists
| Feature | Pi API | UI mock | UI real | Notes |
|---|---|---|---|---|
| Create / list / delete | ✅ | ✅ | ⬜ | |
| Rename | ⬜ | ✅ | ⬜ | |
| Edit tracks (reorder / remove, replace list) | ⬜ | ✅ | ⬜ | `PUT /playlists/{id}/tracks` not hit on the Pi |
| Add a track from the long-press menu | ⬜ | ✅ | ⬜ | |
| Play a playlist (replaces queue, starts track 1) | ⬜ | ✅ | ⬜ | |

## Outputs (speakers)
| Feature | Pi API | UI mock | UI real | Notes |
|---|---|---|---|---|
| List speakers | ✅ | ✅ | ✅ | |
| Switch to Bluetooth speaker (Kitchen) | ✅ | ✅ | ⬜ | Selected via API; UI picker not exercised on real |
| Move a playing stream to a new output | ⬜ | – | ⬜ | |
| Wired (3.5 mm) output | ⬜ | ✅ | ⬜ | |
| HDMI TV audio (no wake) | ⬜ | ✅ | ⬜ | |
| HDMI TV wake / input switch over CEC | ❌ | – | – | TV never answers on CEC; parked (see backend notes) |
| AirPods Pro | ❌ | – | – | Connects but only the mono headset profile; no A2DP |
| "Waking TV…" state shown | – | ✅ | ⬜ | |

## Schedules
| Feature | Pi API | UI mock | UI real | Notes |
|---|---|---|---|---|
| Create / list / delete | ✅ | ✅ | ✅ | Created and deleted through the UI on the Pi; validation errors checked on the API |
| Update (edit) a schedule | ✅ | ✅ | ⬜ | `PUT` used to switch a test schedule off |
| Enable / disable switch | ✅ | ✅ | ⬜ | |
| Item types: search / favorite / clip / playlist | ✅ | ✅ | ✅ | Real: two search items. Favorite/clip = track item. Playlist expansion on the Pi untested (only the "playlist no longer exists" error) |
| **Item start/end (skip an intro, or play a portion)** | ✅ | ✅ | ✅ | Real: a search item played as clip 0:30–0:33, then the next item started at 0:20 |
| Playlist items reject start/end (entries carry their own ranges) | ✅ | ✅ | – | |
| Reorder / edit / remove items | – | ✅ | ⬜ | |
| Search items resolved fresh at run time | ✅ | – | ✅ | Top result looked up on every run |
| Fires at its time on the chosen days | ✅ | – | – | 2026-11-07: a test schedule set for 18:23 started by itself at 18:23 (first poll 18:23:04) on the Pi; no one pressed anything |
| Switches to its destination before playing | ✅ | – | – | Real: the output moved from the Nautica (mpv) to the Cast speaker before the clip started (Cast output only; a Bluetooth or HDMI destination not re-tested) |
| Hard stop after the total duration | ✅ | – | – | Real: 1-minute schedule; the clip ended at 60 s and the schedule closed at its duration, restoring the volume |
| A manual Stop cancels the pending hard stop (and never kills later playback) | ✅ | – | – | Stopped a schedule, played my own track, it kept playing past the hard-stop time |
| Busy-player policy (interrupt / skip) | ⬜ | – | – | `PI_PLAYER_SCHEDULE_CONFLICT` |
| "Run now" | ✅ | ✅ | ✅ | Reports errors (e.g. "nothing to play") instead of failing silently |
| **Target volume** (set before playing, unmutes, restored when the schedule's time is up) | ✅ | ✅ | ✅ | Pi: set 7% on run, held while idle until the end time, then back; a manual Stop restores at once; a volume you change yourself is never overwritten. Real UI: saved and listed ("vol 10%") |
| List: sorted by time, end time, "Next: …", item chips | – | ✅ | ⬜ | Next run uses this device's clock |
| Editor: presets (Every day / Weekdays / Weekends), duration chips with live end time, output pills, Duplicate | – | ✅ | ⬜ | |
| Schedule to a Cast output (target volume 20, clip 0:30–1:00) | ✅ | – | – | Real, on the Kitchen speaker: switched to Cast, volume 40 → 20, clip played, volume back to 40 at the end. The test schedule was deleted afterwards |

## Web UI
| Feature | Pi API | UI mock | UI real | Notes |
|---|---|---|---|---|
| Phone-width layout, no sideways scroll | – | ✅ | ✅ | Checked at 375 px in the browser pane |
| Search / Favorites / Schedules / Help tabs | – | ✅ | ✅ | |
| Mini-player and Now Playing screen | – | ✅ | ✅ | |
| Per-track accent color | – | ✅ | ✅ | |
| Blurred artwork background in Now Playing | – | – | ✅ | Real thumbnail shown; YouTube's 4:3 thumbnails include black bars (cosmetic) |
| Long-press opens menu | – | ✅ | ⬜ | Synthetic pointer events only; **not tried on a real touchscreen** |
| Right-click opens menu | – | ✅ | ✅ | |
| Help tab (visual guide, incl. Clips section) | – | ✅ | ⬜ | Reviewed visually in mock mode |
| Optional `?token=` for auth | ⬜ | – | ⬜ | |

## Service & deployment
| Feature | Status | Notes |
|---|---|---|
| Compile / import on the Pi | ✅ | Python 3.13 venv |
| `mpv-idle` and `pi-player` systemd user services | ✅ | Installed, enabled, running; linger on |
| Services survive a reboot | ⬜ | |
| `git push pi main` deploys via the post-receive hook | ✅ | |
| Token auth (`PI_PLAYER_TOKEN`) | ⬜ | Off by default; API is open on the LAN |
| Data persists across a service restart | ⬜ | Active speaker was restored after restart; favorites/playlists not checked |

## Not built yet
- MCP server for Claude.
- Combined multi-speaker output, shuffle, history, offline cache, multiple profiles, queue persistence across reboot.

## Known intermittent issue
- First UI play of a track once stayed "Loading…" for ~25 s and ended idle with no sound (not reproduced in 3 later tries, 3–4 s each). Suspect: first playback after the Bluetooth sink was idle/suspended. The user service logs are not persisted (`journalctl --user` has no entries), so there is no error trail yet.

## Fixed: long videos stuttering ("plays, stops, plays")
- Cause: YouTube throttles any single request for more than ~10 MiB to ~10 KB/s, and mpv requested the whole file at once, so long videos (hours) played ~10 minutes and then starved. Not Bluetooth, not Wi-Fi.
- Fix: a local chunking proxy (`backend/pi_player/streamproxy.py`) so mpv reads from the Pi and the Pi fetches YouTube in 8 MiB chunks. Check any time with `backend/scripts/stream_check.py` (no audio).
- Still open: Bluetooth speaker sometimes ignores AVDTP "Suspend" (log: "No reply to Suspend request"); the Pi has recorded under-voltage and throttling (`vcgencmd get_throttled` = 0xe0000) and runs warm (~73 °C); `wlan0` is down (Ethernet in use).

## Bluetooth: one music speaker at a time (found 2026-11-07)
- **Cause of the AirPods / Echo / Nautica / Kitchen "Unable to select SEP" failures:** this Pi's BlueZ + PipeWire setup keeps only **one A2DP speaker connected at a time**. A second device gets no music profile (only call-quality headset mode, or it drops). Proven by disconnecting one speaker and watching the other connect with A2DP at once.
- **Fix in the app:** choosing a Bluetooth speaker now disconnects the other Bluetooth speakers first (`Audio._release_other_bluetooth`). Tested on the Pi: Nautica → Kitchen → Nautica → Kitchen, each with the `a2dp-sink` profile.
- **Nautica SP500** is paired, trusted and listed as `nautica` in `speakers.json`. The "Kitchen speaker" is an old **Google Home**, which has a long-known Bluetooth drop/sleep bug; it may need "Hey Google, connect to Bluetooth" (or a fresh "Hey Google, Bluetooth pairing") to wake.
- **Not yet retried** with the one-at-a-time fix: AirPods Pro, Echo Dot (earlier failures were most likely this same limit).
- Restarting PipeWire/WirePlumber re-registers the Bluetooth endpoints; it was done once on 2026-11-07.

## Google Cast output (built 2026-11-07)
The Kitchen speaker (Google Home Mini, 192.168.4.43) is also a Cast device. A `cast` output tells the speaker to fetch the audio from the Pi over Wi-Fi: no Bluetooth link, so none of its drop/sleep problems. Playback goes through a second engine (`cast.py`) behind the same `Player` (`engines.py` has the mpv one). Configure with `{"id":"cast1","name":"…","type":"cast","cast_name":"<Cast friendly name>"}` in `speakers.json`.

| Feature | Status | Notes |
|---|---|---|
| Discover Cast devices (mDNS) | ✅ tested on the Pi | Finds the Home Mini and the Family Room TV Chromecast |
| Select the Cast output, volume read | ✅ tested on the Pi | |
| Play, pause, resume | ✅ tested on the Pi | position and duration follow the speaker |
| Seek (absolute and ±10 s) | ✅ tested on the Pi | |
| Volume and mute | ✅ tested on the Pi | sets the speaker's own volume, not the Pi's |
| Natural end of track | ✅ tested on the Pi | goes idle with an empty queue |
| Queue skip (next) | ✅ tested on the Pi | |
| Clip end (play 20–28 s) | ✅ tested on the Pi | the Pi enforces the end (Cast has no "stop at") |
| Switch speaker while playing (mpv ↔ Cast) | ✅ tested on the Pi | `Player.follow_output` restarts the track at the same position on the new engine (Nautica 9 s → Cast 12 s → Nautica 22 s); only one output plays |
| Schedule to a Cast output | ✅ tested on the Pi | goes through `Audio.select` like any output |
| Pause/volume made outside the app ("Hey Google, pause") | ⬜ not tested | the Pi reads the speaker's state |
| Reconnect after a Pi restart | ⬜ built, not tested | `Audio.restore` reconnects in the background |
| Cast to the TV Chromecast (Family Room TV, `cast_tv`) | ✅ tested on the Pi | 2026-11-09: clip 0:30-0:50 played on the TV with pause, resume and volume (TV volume was 80, set to 15-20, restored to 80). The TV was already on; waking it from standby was not tested |
| Mock mode (`?mock=1`) shows a Cast output | ⬜ not done | |

- Audio format: the Cast engine asks yt-dlp for m4a/AAC (`CAST_FORMAT` in `player.py`); the speaker plays the proxy URL `http://<Pi LAN ip>:8000/_stream/<token>`.
- The service listens on `0.0.0.0:8000`, so the stream proxy only answers localhost (mpv) and the connected Cast speaker's address (`streamproxy.lan_clients`).
- Bugs found while testing Cast (fixed): mpv kept playing a song after a `pi-player` restart (the app forgot it) while Cast played too, so starting a track or switching output now stops the other engine; and a Cast `stop` with nothing playing raised an unhandled pychromecast error, so every Cast call now becomes an `EngineError`. Still open: after a restart the app does not adopt a song mpv is still playing.

## Cast: why plays failed with 502 (found and fixed 2026-11-12)
- **Symptom:** `POST /api/play/...` returned 502 "the Cast speaker did not start playing" ~25 s after the request, only on the Kitchen speaker (Cast). Pause, resume and volume still worked.
- **Cause:** the Google Home was also connected to the Pi **over Bluetooth** (it reconnects by itself). In that state the Home runs its own "Bluetooth Audio" app (`89EA58C1`), which silently ignores Cast load commands. The Home never asked the Pi for the audio, and reported no error.
- **Fix:** before using a Cast output the app disconnects the same speaker's Bluetooth link (`bluetooth_mac` on the cast entry in `speakers.json`; `Audio._release_cast_bluetooth`), and `CastEngine.load` starts the Cast media receiver (`CC1AD845`) when another app is running. Tested muted on the Pi: two plays in a row both started in about 1 s.
- Selecting the Bluetooth output `bt1` again reconnects the speaker over Bluetooth (and Cast would then fail again until you select the Cast output, which disconnects it).
- **Logging added:** every failed request now logs its error text (`pi_player.api`), and the Cast engine logs media status changes, load failures and connection changes (`journalctl _SYSTEMD_USER_UNIT=pi-player.service -b`; the user journal `journalctl --user` is empty because the service output goes to the system journal, which is not persistent across reboots).

## Beats Studio³ headphones (2026-11-22)
- Paired and trusted as `kp beats` ("KP Beats Headphone"). Selecting it from the app failed with `409 sink ... is not available` because the `sink` in `speakers.json` had colons (`bluez_output.2C:82:17:F1:DB:66`); PipeWire names Bluetooth sinks with underscores (`bluez_output.2C_82_17_F1_DB_66`). Fixed in the Pi's config, then selecting it connected with the `a2dp-sink` profile. **Tip:** copy the sink name from `pactl list short sinks` (only the part before the trailing `.1`).

## Paused track stays paused when the output changes (2026-12-30)
- **Bug:** changing output while a track was paused started it playing on the new output. Fixed in `Player.follow_output`, which passes the paused state through `engine.load`.
- **Correction:** the HTTP 403s seen while testing this were first blamed on loading already paused. They were bad YouTube URLs (next section). Both engines still load playing, muted, and pause once ready, which works.
- **Silent load:** the load is muted (mpv's mute, or the speaker's mute on Cast) and the previous mute state is restored after the pause. Tested with outputs already muted, so the unmuted-to-unmuted restore is checked by code only.
- **Tested on the Pi (muted, no sound):** Kitchen (Cast) → clip played, paused at 35.9 s → switched to the wired jack → still paused at 35.9 s → resumed at 40 s → stopped. A switch that is not paused also carries over cleanly.

## Bad YouTube stream URLs, HTTP 403 (fixed 2026-12-30)
- **Symptom:** a play failed with 502, or sat on "Loading…" for 25 s and gave up. Trying again usually worked.
- **Cause:** about 1 in 5 of the stream URLs YouTube gives out serve only the first ~1 MiB and answer 403 for the rest, for good. Waiting 35 s did not help, and the proxy's retries reused the same URL. The `android_vr` client was refused every time; `tv,web_embedded` did not resolve.
- **Fix:** `streamproxy.register` asks for the last byte before playing and raises `StreamRefused` on 403; `Player._open_stream` then resolves a new URL, up to 4 attempts. Each extra attempt adds about 4 s.
- **Tested on the Pi (no sound):** 30 stream opens, 6 hit a bad URL first, all 30 ended with a stream that was served. ✅ Not yet seen on a play through a speaker. ⬜

## Send an audio file from iPhone (built 2026-12-30)
Tested on the Pi with a separate instance and a silent mpv, using files made with ffmpeg.

| Feature | Status | Notes |
|---|---|---|
| Upload as a form or bare body; mp3, opus, m4a | ✅ | Title and artist from the file's tags, else the file name |
| Plays at once; `?play=next/last/no` | ✅ | The queue moved on to a sent file by itself |
| Refuses non-audio, playlists (also renamed to .mp3), empty and too-big files | ✅ | |
| Delete by age, keeping the one playing; favorites and playlists cleaned too | ✅ | File ages were set back 8 days |
| Delete a file, including while it plays | ✅ | |
| File served to a Cast speaker (`/_stream`, ranges) | ✅ | HTTP only; not yet played on a real Cast speaker ⬜ |
| Files tab, Delete file menu, Help section | ✅ | Checked in the demo (`?mock=1`) at phone width and desktop; the real app not yet opened in the browser |
| The Shortcut on a real iPhone, from WhatsApp | ✅ | Works (user, 2026-12-30). Setup steps are in Help → Send from iPhone |
