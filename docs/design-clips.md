# Design: clips (portions of a track)

Status: **phases 1 and 2 built and tested** (range tags, play a clip, Clips list, clips in the queue and in playlists). Phase 3 (schedules) not built. Decisions from the user are marked ✔.

## Decisions
- ✔ **Model:** a tag gets an optional end time. No end = a point bookmark (today); with an end = a **clip**.
  Favorites gets a **Clips** sub-tab listing all clips across tracks, playable and queueable directly.
- ✔ **At the end of a clip:** stop, or advance to the next queue item (same as a short track ending).
  Looping is an optional extra for later.
- ✔ **Scope:** clips work in favorites/tags, in the queue and playlists, and in schedules (all three).

## Behavior
- A clip plays from its start to its end; Now Playing says "Clip m:ss–m:ss" and offers **Play full track**.
- Resume positions are saved for full tracks only. Clips always start at their start.
- Creating a clip: **Start / End** buttons while listening, typed `m:ss` times (works while idle),
  quick lengths ("from here for 30 s / 1 min / 5 min"), turn a point tag into a clip by adding an end.
  Later: drag two handles on the progress bar.
- The progress bar shows a clip as a colored band; chips read "2:05–3:10 The sax solo".
- Schedules: a `track` or `search` item may carry `start` (skip an intro) and optional `end`.
- End must be after start and, when the duration is known, not past it. Live streams (no duration) can have a
  start offset but no end.

## Implementation sketch
| Layer | Change |
|---|---|
| DB | `tags.end_position REAL NULL`; `playlist_items` gains `start_position`, `end_position` (nullable); schedule item JSON gains `start`, `end`. Queue items carry `start`, `end` in memory. |
| mpv | Play with `start`/`end`: set `start` before `loadfile` (or seek after load, as today) and set the `end` property; mpv ends the file with reason `eof`, so `_advance` already moves on. Clear `end` when loading a normal track. |
| API | `POST /play/{id}?start=&end=`; `POST /tracks/{id}/tags` accepts `end_position`; `GET /clips`; queue items and playlist tracks accept `start`/`end`; schedule items accept `start`/`end`. |
| UI | Tag sheet: end time field and quick lengths; Now Playing: Start/End mark buttons, band on the scrub bar, "Play full track"; Favorites → Clips sub-tab; queue/playlist rows show the range; schedule item editor gets optional start/end. |

## Risks / open points
- YouTube stream seeks can land about a second off; fine for listening, not frame-exact.
- Playlist items become `(track, start, end)`, so the same track can appear several times with different ranges.
- Clips keep pointing at a video id; if the video is removed the clip stops working (same as favorites).
- Optional later: loop N times, short fade-out at the end.

## Build order
1. Backend: `end` support in play/queue, `tags.end_position`, `GET /clips`; UI: tag sheet with end time, Start/End
   marks, scrub band, Clips list. Test with a short real track.
2. Queue and playlist items carrying ranges (DB migration for `playlist_items`).
3. Schedule items with `start`/`end`.
4. Loop, drag handles, fades.
