# Pi Player — future ideas and to-do

Last updated: 2026-10-02. Ideas are not commitments. Status of what exists is in [features.md](features.md).

## Parked: party mode
Several people add songs during a listening party. Brainstormed, **not started** (the three design questions were left open).
- Host starts a party and gets a join link + QR code; guests open it, pick a nickname, and see only a simple page
  (now playing, queue, search and add). They can't change volume, outputs, schedules or settings.
- Fairness: per-guest limit on queued songs (default 3), optional round-robin ordering, upvotes, no duplicates or
  very long tracks, a "house playlist" fallback so music never stops.
- Skipping: vote to skip (about half the active guests, minimum 2); the host can always skip.
- End of party: save everything played as a playlist ("Party Oct 2").
- **Open decisions:** how guests join (link/QR + nickname with a host token required — recommended — vs link only vs PIN),
  queue order (round-robin + upvotes vs first-come vs votes), who can skip.
- **Prerequisite:** the API has no login today. Party mode only makes sense once the host token (`PI_PLAYER_TOKEN`) is on,
  with guests using a separate party link.

## Next up (small, high value)
- **"Make clip" shortcut in Now Playing:** Start-here / End-here buttons under the progress bar, instead of going through Tags.
- **Backend log file:** user-service logs aren't kept (`journalctl --user` is empty), so the intermittent "stuck Loading…"
  play couldn't be diagnosed. Write `~/.config/pi-audio/pi-player.log`, with a log viewer link in the app.
- **Edit a clip's range** in place (tags and playlist entries are add/delete only today).
- **Crop YouTube's black thumbnail bars** in Now Playing artwork (cosmetic).
- **Install as an app (PWA):** home-screen icon and full-screen on the phone.
- **Lock-screen / media keys controls** through the browser Media Session (play, pause, next, title and artwork).
- **Shuffle** for the queue and playlists.
- **Play history ("Recently played")** as a safety net for things you forgot to star.

## Playback ideas
- Loop a clip N times or forever; short fade-in/fade-out at clip and schedule edges.
- **Alarm mode:** a schedule that fades the volume up gradually (wake-up), and a sleep timer that fades down.
- Per-schedule volume ("morning news at 30%").
- Gapless / crossfade between tracks.
- Skip silence, and playback speed for podcasts (1.25x / 1.5x) with the pitch kept.
- Remember the last queue across a reboot.
- Equalizer or a "night mode" volume compressor.

## Library and discovery
- Related videos / "play something similar" when the queue ends.
- Podcasts and RSS feeds, internet radio streams (live, no end time).
- Search inside your tags and clips, and tag/colour labels.
- Import and export (favorites, playlists, tags, schedules) as a backup file.
- Chapters from the video description as automatic tags.
- Offline cache of favorited tracks so playback survives a flaky connection.

## Outputs and home
- Play to more than one speaker at once (combined sink), with per-speaker volume.
- Per-playlist or per-schedule default output; follow-me output by time of day.
- Voice announcements (text-to-speech) before a schedule starts, such as "Good morning, here is the news".
- Smart-home hooks (webhook on start/stop, turn the TV on over a smart plug if CEC never works).
- Multiple profiles for a household (separate favorites, tags and playlists).
- Read-only "now playing" page for a TV or tablet.

## AI / MCP
- **MCP server** so Claude can search, play, queue, set schedules and create clips ("add the best 5 minutes of this
  podcast"). It would wrap the same HTTP API; requires the token.
- Natural-language schedule creation ("play the news every weekday at 7:30 on the kitchen speaker").
- Auto-summaries of what played today.

## Known problems to revisit
- **TV wake over CEC:** the LG TV never answers on CEC even with SIMPLINK on (parked). Try another cable/port, or a smart plug.
- **AirPods Pro:** connect only as a mono headset (no A2DP) after a clean re-pair; needs the Bluetooth/PipeWire investigation.
- **Intermittent first-play stall** (~25 s "Loading…"): cause found and fixed 2026-12-30, bad YouTube stream URLs (see `docs/features.md`).
- **Pi power and heat:** past under-voltage/throttling flags and ~73 °C; use a proper 5 V / 3 A supply and a heatsink or fan.
- **No access control:** anyone on the LAN can control the Pi until `PI_PLAYER_TOKEN` is set.
- Per-device volume can drift when a Bluetooth speaker's own buttons change it (the app now re-reads it every few seconds).

## Verification backlog (built but not yet proven on the Pi)
Full list in [features.md](features.md). Highlights:
- A schedule firing by itself at its time, and its hard stop firing for real.
- A schedule that switches to its chosen output first; the busy-player skip/interrupt setting.
- Playlist item expansion inside a schedule on the Pi; schedule edit/toggle through the UI.
- Repeat one / repeat queue actually repeating; sleep timer stopping playback when it fires.
- Real touch long-press on a phone; dragging the progress bar; surviving a reboot.

## Added 2026-11-07
- **Cast to Google Home instead of Bluetooth (built 2026-11-07, see docs/features.md):** the Kitchen speaker is a Google Home (a Cast device). Sending the stream over Wi-Fi (e.g. pychromecast) avoids its Bluetooth sleep/drop bug and can wake it on demand. Would be a new output type next to bluetooth / hdmi / wired.
- **Retry AirPods Pro and Echo Dot** now that only-one-A2DP-speaker is understood (disconnect the other speaker first).
- **Show "connect" help in the output picker** when a Bluetooth speaker can't be reached (e.g. "wake the speaker or say Hey Google, connect to Bluetooth").
- **Detect a dead Bluetooth output:** the Google Home can show as "connected" while giving the Pi no audio output (its AVDTP "Start" times out), so the app says it's playing on it while the sound goes to the Pi's headphone jack. Fix seen on 2026-11-07: re-select the speaker (POST /api/speakers/bt1). Idea: if the active output's sink is missing, show a warning in the app and offer to reconnect (or reconnect automatically).

## Future enhancements (added 2026-12-30)
- **Share a YouTube link from the phone:** a second shortcut (or widening the existing one) that accepts URLs, so the YouTube app's Share → *Send to Pi* plays the video on the current output. Needs a small endpoint that reuses the YouTube play path. The current file shortcut does not accept links; sharing from YouTube likely won't show it at all.
