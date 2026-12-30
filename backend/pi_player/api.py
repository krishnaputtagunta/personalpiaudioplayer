from __future__ import annotations

import hmac
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from starlette.datastructures import UploadFile

from . import config, ytdlp
from .db import HISTORY_LIMIT
from .errors import BadRequest, NotFound, PiPlayerError
from .schemas import (
    FavoriteIn, MuteIn, NameIn, PlaylistImportIn, PlaylistIn, PlaylistTracksIn, PositionIn,
    QueueAdd, QueueMove, RepeatIn, SaveQueueIn, ScheduleIn, SleepIn, TagIn, Track, VolumeIn,
)
from .files import is_file
from .services import audio, db, files, player, scheduler


def require_token(authorization: str | None = Header(default=None), token: str | None = Query(default=None)):
    if not config.TOKEN:
        return
    supplied = token or (authorization or "").removeprefix("Bearer ").strip()
    if not hmac.compare_digest(supplied, config.TOKEN):
        raise HTTPException(401, "invalid or missing token")


router = APIRouter(dependencies=[Depends(require_token)])


def _dump(t: Track) -> dict:
    return t.model_dump()


# ---- search / import ---------------------------------------------------------------------
@router.get("/search")
async def search(q: str = Query(min_length=1), limit: int = Query(10, ge=1, le=25)):
    """A text query, a video URL (-> one result) or a playlist URL (-> its entries, not yet saved)."""
    kind, value = ytdlp.classify(q)
    if kind == "video":
        track = await ytdlp.video_info(value)
        db.upsert_track(track)
        return {"kind": "video", "results": [track]}
    if kind == "playlist":
        title, tracks = await ytdlp.expand_playlist(value)
        return {"kind": "playlist", "title": title, "results": tracks, "url": value}
    results = await ytdlp.search(value, limit)
    for t in results:
        db.upsert_track(t)
    return {"kind": "search", "results": results}


@router.post("/playlists/import")
async def import_playlist(body: PlaylistImportIn):
    kind, value = ytdlp.classify(body.url)
    if kind != "playlist":
        raise BadRequest("not a YouTube playlist URL")
    title, tracks = await ytdlp.expand_playlist(value)
    if not tracks:
        raise BadRequest("playlist is empty or unavailable")
    return db.create_playlist(body.name or title, tracks)


# ---- files sent from a phone -------------------------------------------------------------
@router.get("/files")
async def list_files():
    return {"files": files.list(), "days": config.FILE_DAYS}


@router.post("/files")
async def receive_file(request: Request, play: Literal["now", "next", "last", "no"] = "now", name: str | None = None):
    """Save an audio file and play it. Takes a form with a file field (any field name), or the bare file as the body.
    `message` in the reply is meant to be shown to the person who sent it."""
    length = request.headers.get("content-length", "")
    if length.isdigit():
        files.check_size(int(length))  # refuse before reading it all
    if request.headers.get("content-type", "").startswith("multipart/form-data"):
        async with request.form() as form:
            upload = next((v for v in form.values() if isinstance(v, UploadFile)), None)
            if not upload:
                raise BadRequest("no file was sent (in the Shortcut, the form field must be of type File)")

            async def chunks():
                while data := await upload.read(1024 * 1024):
                    yield data
            track = await files.save(chunks(), name or upload.filename)
    else:
        track = await files.save(request.stream(), name)

    title, playing = track["title"], False
    if play == "now":
        try:
            await player.play(track["id"])
            playing, message = True, f"Playing “{title}”"
        except PiPlayerError as e:
            message = f"Saved “{title}”, but could not play it: {e}"
    elif play == "no":
        message = f"Saved “{title}”"
    else:
        player.queue_add(track, play == "next")
        message = f"Added “{title}” to the queue"
    return {"message": message, "playing": playing, "track": track}


@router.delete("/files/{track_id}")
async def delete_file(track_id: str):
    if not is_file(track_id):
        raise NotFound("no such file")
    await player.delete_file(track_id)
    return {"ok": True}


# ---- transport ---------------------------------------------------------------------------
@router.post("/play/{track_id}")
async def play(track_id: str, start: float = Query(0, ge=0), end: float | None = Query(None, ge=0)):
    """`end` makes it a clip: playback stops (or moves to the next queued item) at that time."""
    return await player.play(track_id, start, end)


@router.post("/pause")
async def pause():
    await player.pause()
    return await player.now_playing()


@router.post("/resume")
async def resume():
    await player.resume()
    return await player.now_playing()


@router.post("/stop")
async def stop():
    await scheduler.stop_run()  # a manual Stop also ends any schedule's pending hard stop and volume
    await player.stop()
    return await player.now_playing()


@router.post("/next")
async def next_track():
    await player.next()
    return await player.now_playing()


@router.post("/seek/{position}")
async def seek(position: float):
    await player.seek(position)
    return await player.now_playing()


@router.post("/seek-relative/{delta}")
async def seek_relative(delta: float):
    await player.seek_relative(delta)
    return await player.now_playing()


@router.get("/now-playing")
async def now_playing():
    return await player.now_playing()


# ---- queue -------------------------------------------------------------------------------
@router.get("/queue")
async def get_queue():
    return {"queue": player.queue, "repeat": player.repeat}


@router.post("/queue")
async def queue_add(body: QueueAdd):
    player.queue_add(_dump(body.track), body.next)
    return {"queue": player.queue}


@router.post("/queue/move")
async def queue_move(body: QueueMove):
    player.queue_move(body.from_index, body.to_index)
    return {"queue": player.queue}


@router.post("/queue/clear")
async def queue_clear():
    player.queue.clear()
    return {"queue": player.queue}


@router.post("/queue/play/{index}")
async def queue_play(index: int):
    await player.queue_play(index)
    return await player.now_playing()


@router.delete("/queue/{index}")
async def queue_remove(index: int):
    player.queue_remove(index)
    return {"queue": player.queue}


@router.post("/queue/save-as-playlist")
async def queue_save(body: SaveQueueIn):
    tracks = list(player.queue)
    if body.include_current and player.current:
        tracks.insert(0, player.current_item())  # keeps the clip range if a clip is playing
    if not tracks:
        raise BadRequest("the queue is empty")
    return db.create_playlist(body.name, tracks)


# ---- modes -------------------------------------------------------------------------------
@router.post("/repeat")
async def set_repeat(body: RepeatIn):
    player.repeat = body.mode
    return {"repeat": player.repeat}


@router.get("/volume")
async def get_volume():
    await audio.sync_volume(0)
    return {"level": audio.volume, "muted": audio.muted}


@router.post("/volume")
async def set_volume(body: VolumeIn):
    await audio.set_volume(body.level)
    return {"level": audio.volume, "muted": audio.muted}


@router.post("/mute")
async def mute(body: MuteIn | None = None):
    await audio.set_mute(body.muted if body else None)
    return {"level": audio.volume, "muted": audio.muted}


@router.post("/sleep")
async def sleep_set(body: SleepIn):
    player.set_sleep(body.minutes)
    return {"sleep_remaining": body.minutes * 60}


@router.delete("/sleep")
async def sleep_cancel():
    player.set_sleep(None)
    return {"sleep_remaining": None}


# ---- speakers ----------------------------------------------------------------------------
@router.get("/speakers")
async def list_speakers():
    return {"speakers": await audio.list_speakers(), "active": audio.active_id}


@router.post("/speakers/{speaker_id}")
async def select_speaker(speaker_id: str):
    """For HDMI this blocks while the TV is woken (a few seconds); clients should show 'Waking TV…'."""
    return await audio.select(speaker_id)


# ---- favorites & tags --------------------------------------------------------------------
@router.get("/favorites")
async def list_favorites():
    return {"favorites": db.list_favorites()}


@router.put("/favorites/{track_id}")
async def add_favorite(track_id: str, body: FavoriteIn):
    if body.track.id != track_id:
        raise BadRequest("track id mismatch")
    position = body.position
    if position is None and player.current and player.current["id"] == track_id:
        position = await player.position()  # favoriting the playing track saves its position
    db.add_favorite(_dump(body.track), position)
    return {"ok": True}


@router.delete("/favorites/{track_id}")
async def remove_favorite(track_id: str):
    db.remove_favorite(track_id)
    return {"ok": True}


@router.post("/favorites/{track_id}/position")
async def set_position(track_id: str, body: PositionIn):
    if not db.is_favorite(track_id):
        raise NotFound("not a favorite")
    db.set_favorite_position(track_id, body.position)
    return {"ok": True}


@router.get("/tracks/{track_id}/tags")
async def list_tags(track_id: str):
    return {"tags": db.list_tags(track_id)}


@router.post("/tracks/{track_id}/tags")
async def add_tag(track_id: str, body: TagIn):
    track = db.get_track(track_id)
    if not track:
        raise NotFound("unknown track; search for it or favorite it first")
    if track["duration"] and (body.position > track["duration"] or (body.end_position or 0) > track["duration"]):
        raise BadRequest(f"time is past the end of the track ({track['duration']:.0f}s)")
    return db.add_tag(track_id, body.position, body.description.strip(), body.end_position)


@router.get("/clips")
async def list_clips():
    """All clips (tags with an end time) across tracks, each with its track metadata."""
    return {"clips": db.list_clips()}


@router.get("/history")
async def list_history(limit: int = HISTORY_LIMIT):
    """Recently played tracks, newest first, each track once."""
    return {"history": db.list_history(max(1, min(limit, 100)))}


@router.delete("/history")
async def clear_history():
    db.clear_history()
    return {"ok": True}


@router.delete("/tags/{tag_id}")
async def delete_tag(tag_id: int):
    if not db.delete_tag(tag_id):
        raise NotFound("no such tag")
    return {"ok": True}


# ---- playlists ---------------------------------------------------------------------------
def _playlist(playlist_id: int) -> dict:
    p = db.get_playlist(playlist_id)
    if not p:
        raise NotFound("no such playlist")
    return p


@router.get("/playlists")
async def list_playlists():
    return {"playlists": db.list_playlists()}


@router.post("/playlists")
async def create_playlist(body: PlaylistIn):
    return db.create_playlist(body.name, [_dump(t) for t in body.tracks])


@router.get("/playlists/{playlist_id}")
async def get_playlist(playlist_id: int):
    return _playlist(playlist_id)


@router.patch("/playlists/{playlist_id}")
async def rename_playlist(playlist_id: int, body: NameIn):
    _playlist(playlist_id)
    db.rename_playlist(playlist_id, body.name)
    return _playlist(playlist_id)


@router.delete("/playlists/{playlist_id}")
async def delete_playlist(playlist_id: int):
    if not db.delete_playlist(playlist_id):
        raise NotFound("no such playlist")
    return {"ok": True}


@router.put("/playlists/{playlist_id}/tracks")
async def set_playlist_tracks(playlist_id: int, body: PlaylistTracksIn):
    _playlist(playlist_id)
    db.set_playlist_tracks(playlist_id, [_dump(t) for t in body.tracks])
    return _playlist(playlist_id)


@router.post("/playlists/{playlist_id}/tracks")
async def append_playlist_track(playlist_id: int, track: Track):
    _playlist(playlist_id)
    db.append_to_playlist(playlist_id, _dump(track))
    return _playlist(playlist_id)


@router.post("/playlists/{playlist_id}/play")
async def play_playlist(playlist_id: int):
    """Replaces the queue with the playlist and starts track 1."""
    await player.play_tracks(_playlist(playlist_id)["tracks"])
    return await player.now_playing()


# ---- schedules ---------------------------------------------------------------------------
def _schedule_dict(body: ScheduleIn) -> dict:
    d = body.model_dump()
    if d["destination_id"]:
        audio._get(d["destination_id"])  # 404 on unknown destination
    return d


@router.get("/schedules")
async def list_schedules():
    return {"schedules": db.list_schedules()}


@router.post("/schedules")
async def create_schedule(body: ScheduleIn):
    return db.save_schedule(_schedule_dict(body))


@router.put("/schedules/{schedule_id}")
async def update_schedule(schedule_id: int, body: ScheduleIn):
    if not db.get_schedule(schedule_id):
        raise NotFound("no such schedule")
    return db.save_schedule(_schedule_dict(body), schedule_id)


@router.delete("/schedules/{schedule_id}")
async def delete_schedule(schedule_id: int):
    if not db.delete_schedule(schedule_id):
        raise NotFound("no such schedule")
    return {"ok": True}


@router.post("/schedules/{schedule_id}/run")
async def run_schedule(schedule_id: int):
    """Fire a schedule immediately (for testing), ignoring its time/days."""
    s = db.get_schedule(schedule_id)
    if not s:
        raise NotFound("no such schedule")
    await scheduler.run(s, raise_errors=True)
    return await player.now_playing()
