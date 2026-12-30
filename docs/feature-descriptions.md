# Pi Player — features and what they do

What each feature is, how you use it, and how it behaves. For what has been tested see
[features.md](features.md); for the technical spec and API see [spec.md](spec.md).

Pi Player turns a Raspberry Pi into a headless YouTube audio player. You control it from a phone-friendly
web page (and later from an MCP server so Claude can drive it). The Pi plays through a Bluetooth speaker,
an HDMI TV or a wired speaker; the screen can stay off.

---

## 1. Finding and starting music

### Search
Type a query in the search box and press Enter. Results show a thumbnail, title, channel and length. Search
uses YouTube directly through `yt-dlp`, so no API key is needed, but it can occasionally be slow or break
when YouTube changes (updating `yt-dlp` fixes that).

### Paste a link
- A **video link** shows that single video as the result.
- A **playlist link** shows a banner with the playlist's tracks and an **Import** button, which saves it as
  a new playlist you name.

### Play
Tap a result to play it on the current output. The Pi looks up a fresh audio stream each time (links expire,
so they are never stored). Audio only; no video is downloaded or shown. A mini-player appears at the bottom.

---

## 2. Playback controls

| Control | What it does |
|---|---|
| Play / Pause | Pauses and resumes in place. |
| Stop | Ends playback and clears the "now playing" state. The queue is kept. |
| −10 / +10 | Jumps back or forward ten seconds. |
| Progress bar | Tap or drag to jump to any point. Shows elapsed and total time. |
| Next | Plays the next queued track (stops if the queue is empty). |
| Volume | Speaker button in the top bar (always available) opens a sheet with a big percentage, slider, −/+ 5 buttons, presets (10 / 25 / 50 / 75 / 100) and Mute. Now Playing also has a slider. The page tracks changes made outside the app. |

**Now Playing** is the full-screen view, opened by tapping the mini-player. It has a blurred, color-tinted
background that changes with each track, big artwork, and all the controls above.

### Repeat
One button cycles **off → repeat one → repeat queue**. Repeat one loops the current track. Repeat queue plays
each track and moves it to the back of the queue, so the queue loops forever.

### Sleep timer
Moon icon → choose 15, 30, 45, 60 or 90 minutes. Playback stops hard when it runs out and the queue is
cleared. The remaining minutes show under the icon. Cancel it any time.

---

## 3. Queue ("up next")

- **Add to queue** puts a track at the end. **Play next** puts it at the front. Neither interrupts what is playing.
- The queue sheet (queue icon, with a count badge) lets you tap a track to jump to it, reorder with arrows,
  remove items, or clear everything.
- When a track ends, the next queued one starts automatically.
- **Save as playlist** turns the current queue (and the playing track) into a saved playlist.

---

## 4. Favorites

### Favoriting
Tap ★ on any track to keep it in the **Favorites → Tracks** list.

### Resume where you left off
While a favorite plays, the Pi saves your position every few seconds, and again when you pause, stop or seek.
Finishing a track clears its saved position. Tapping a favorite that has a saved position shows two buttons:
**Resume at m:ss** and **Start over**. Favorites with no saved position just play from the start.

### Tags
Tags are bookmarks inside a track: a time plus a short note, like "2:05 – the sax solo".
- Add one from Now Playing (tag icon): the current time is filled in, and you can edit it.
- Or hold a favorite and choose **Tags…** to add one without playing it. Type the time as `1:23`.
  A time past the end of the track is rejected.
- Tap a tag to play the track from that point (loading it first if it isn't playing). Tags appear as chips under
  the title and as small ticks on the progress bar.
- Tags belong to the track, so they appear wherever you meet that track.

### Clips (portions of a track)
A **clip** is a portion of a track, such as the best 5 minutes of a long podcast. Technically it is a tag with an
**end** time: no end is a bookmark, with an end it is a clip.

**Make one.** Open the Tags sheet (the bookmark icon in Now Playing, or hold any track and choose **Tags…**; the track
doesn't have to be playing). Enter a **Start** and an **End** as `m:ss`. While the track plays, **Now** fills the current
time; **+15 s / +30 s / +1 min / +5 min** set the end from the start. The end must be after the start and not past the end of
the track. Live streams have no length, so they can't have an end.

**Find and play them.** **Favorites → Clips** lists every clip with its range and length. Tap one to play only that
portion. When it reaches its end it stops, or the next queued item starts, exactly like a short track finishing.
Now Playing shows "Clip m:ss–m:ss" with a **Play full track** button (continues the whole track from where you are) and a
band on the progress bar. A clip's menu (the ⋯ button, or hold it) offers **Play clip, Play next, Add to queue,
Add to playlist…, Edit tags for this track…, Delete clip**.

**Use them elsewhere.**
- **Queue:** queue rows show the clip range, and **repeat one / repeat queue** replays a clip as a clip.
- **Playlists:** a playlist entry keeps its start and end, so the same track can appear several times with different
  ranges, and playing the playlist plays each portion in turn. **Save as playlist** from the queue keeps clip ranges.
- **Schedules:** add a **Clip** item (its range is filled in), or give a Search/Favorite item a **Start** to skip an
  intro or an **End** to stop early (see Schedules).

**Good to know.** A clip always starts at its start; resume positions apply to full tracks only. Seeks on YouTube
streams can land about a second off, so clips aren't frame-exact. The Help tab has a Clips section with pictures.

### Recent (play history)

**Favorites → Recent** lists the last 20 tracks you played, newest first, with how long ago ("5 min ago"). Each track appears once: playing it again moves it to the top instead of adding a duplicate. A clip counts as its track. Tap a row to play it, star it to keep it, hold it for the usual menu, or **Clear history** to empty the list. It is kept on the Pi, so every phone sees the same list and it survives restarts.

### Files (sent from your phone)

Share an audio file from WhatsApp, or any iPhone app, to the **Send to Pi** shortcut and it plays on the current output. **Favorites → Files** lists what you sent and when each will be deleted: 7 days after it arrived, even if starred. Hold a file and choose **Delete file** to remove it sooner. Help → *Send from iPhone* has the one-time setup.

## 5. Playlists

Named, ordered lists of tracks (**Favorites → Playlists**).
- **Create** from the queue, from a track's menu (**Add to playlist…**), by importing a YouTube playlist link,
  or with **New playlist** (then add tracks later).
- **Play**: tap a playlist. It replaces the queue and starts from track 1.
- **Edit tracks**: reorder or remove tracks, then Save. **Rename** and **Delete** are in the ⋯ menu.
- Playlists don't remember positions inside tracks; each track starts from the beginning. (Tags still work.)

---

## 6. Long-press menu

Hold a track (or right-click on a computer) for the actions menu: **Play now, Play next, Add to queue,
Add to playlist…, Tags…, Add/Remove favorite**. Holding a playlist row opens its menu (Play, Edit, Rename, Delete).
Tapping the row itself keeps its normal action.

---

## 7. Outputs (speakers and TV)

Choose where sound goes with the chip at the top right, or the speaker icon in Now Playing. One output is
active at a time, and audio that is already playing moves over without restarting.

| Type | Behavior |
|---|---|
| **Bluetooth** | The Pi connects to the speaker for you when you pick it. The speaker must be on and in range. |
| **HDMI TV** | The Pi first tries to switch the TV on and select its input (HDMI-CEC), waits a few seconds, then routes audio. The screen shows "Waking TV…". If CEC doesn't work with your TV, turn it on yourself. |
| **Wired** | The 3.5 mm jack or a USB sound card. Always ready. |
| **Cast** | A Google Home, Nest or Chromecast on your Wi-Fi. The Pi tells the speaker which audio to play and the speaker fetches it itself, so there is no Bluetooth link to drop. Pause, seek and skip are sent to the speaker; the volume control sets the speaker's own volume. Add it to `speakers.json` as `"type": "cast"` with its Cast name. |

Outputs are defined in `speakers.json` on the Pi (friendly name → hardware sink, plus the Bluetooth address,
HDMI details or Cast name). The last chosen output is remembered across restarts.

---

## 8. Schedules (automatic playback)

A schedule plays things at a set time, even when no one has the page open. The Pi runs it itself.

Each schedule has:
- **Name** and an **on/off switch** (turn off to pause it without deleting).
- **Start time** (the Pi's local time) and **days of the week**.
- **Total duration** in minutes — playback hard-stops exactly then, even mid-track.
- **Destination**: which output to use. For the TV this includes the wake step first.
- **Items, played in order.** Each item is one of:
  - **Search** — a query, searched again every time the schedule runs, playing the top result. This is for
    content that changes daily, such as news or a market update. A channel name in the query gives steadier results.
  - **Favorite** or **Clip** — one specific saved track, or a portion of one.
  - **Playlist** — all of a playlist's tracks in order.

**Start and end for an item.** A **Search**, **Favorite** or **Clip** item can have an optional **Start** and **End**:
- Start only skips an intro: "the news, starting at 0:40".
- Start and End plays just that portion, then moves to the next item.
- Choosing a **Clip** fills its start and end for you (you can still adjust them).
- A **Playlist** item doesn't take a start/end: its entries already carry their own clip ranges.

**The schedule list** is sorted by time and shows when it ends ("07:30 to 07:50"), the next run ("Next: Tomorrow 07:30",
based on this device's clock), the days, duration and output, and chips for the first items. **The editor** has sections
(When, How long, Play through, Plays in order): quick day presets (Every day / Weekdays / Weekends), duration chips with a
live end time, output pills with icons, numbered items you can reorder, edit or remove, **Run now**, **Duplicate**
(creates a switched-off copy) and **Delete**. If **Run now** can't start (output unavailable, nothing found), it says why.

**Volume.** A schedule can set its own level (0–100%), or keep whatever the Pi is at. The Pi sets it before the first
track plays and unmutes if needed, so a quiet morning schedule never starts loud. When the schedule's time is up, the
volume goes back to what it was. It isn't changed back if you adjusted it yourself in the meantime, and a manual Stop
returns it immediately. A schedule's list row shows "vol 30%" when one is set.

**Stopping.** A schedule stops at its total duration even mid-track, but only if its own tracks are still playing: if you
pressed Stop, or started something else, the schedule leaves your playback alone.

Use **Run now** inside a schedule to test it immediately. If something is already playing when a schedule starts,
the schedule takes over (it can be configured to skip instead).

Example: "Morning news" — 07:30, Mon–Fri, 20 min, Kitchen speaker: search "morning news briefing", search
"AAPL stock today", then the "Weather" playlist; everything stops at 07:50.

---

## 9. The web page

- Phone-first layout with four tabs: **Search, Favorites, Schedules, Help**.
- **Help** is a visual guide: annotated screens, gestures, icon legend and troubleshooting.
- **Demo mode** (`?mock=1` at the end of the address) runs the whole page against a fake player, with no sound
  and nothing changed on the Pi. It's a safe way to practice or to test the layout.
- Served by the backend itself; open `http://<pi-address>:8000/`. If a token is configured, open it once with
  `?token=<token>`; the page remembers it.

---

## 10. Running on the Pi

- Two background services start at boot: `mpv-idle` (the audio engine) and `pi-player` (the backend, web page,
  scheduler and resume-position saver).
- Favorites, tags, playlists and schedules are stored in a small database on the Pi, so every phone and
  computer sees the same data.
- There is no login by default; anyone on your network can control it. Set `PI_PLAYER_TOKEN` to require a token.

---

## Planned, not built

- **MCP server** so Claude can search, play and control the Pi.
- Shuffle, play history, a combined multi-speaker output, offline caching, multiple profiles, and a queue that
  survives a reboot.
