from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_validator


class Track(BaseModel):
    id: str
    title: str = ""
    channel: str = ""
    duration: float | None = None
    thumbnail: str | None = None
    # Optional clip range: when set, only this portion is played (queue items and playlist entries).
    start: float | None = Field(default=None, ge=0)
    end: float | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def _clip_range(self):
        if self.end is not None and (self.start or 0) >= self.end:
            raise ValueError("clip end must be after its start")
        return self


class QueueAdd(BaseModel):
    track: Track
    next: bool = False


class QueueMove(BaseModel):
    from_index: int
    to_index: int


class RepeatIn(BaseModel):
    mode: Literal["off", "one", "queue"]


class VolumeIn(BaseModel):
    level: int = Field(ge=0, le=100)


class MuteIn(BaseModel):
    muted: bool | None = None  # omit to toggle


class SleepIn(BaseModel):
    minutes: int = Field(gt=0, le=720)


class FavoriteIn(BaseModel):
    track: Track
    position: float | None = None


class PositionIn(BaseModel):
    position: float | None = Field(default=None, ge=0)  # null clears the resume point


class TagIn(BaseModel):
    position: float = Field(ge=0)
    end_position: float | None = Field(default=None, ge=0)  # set => the tag is a clip (a portion)
    description: str = Field(default="", max_length=300)

    @model_validator(mode="after")
    def _range(self):
        if self.end_position is not None and self.end_position <= self.position:
            raise ValueError("end must be after start")
        return self


class NameIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class PlaylistIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    tracks: list[Track] = []


class PlaylistTracksIn(BaseModel):
    tracks: list[Track]


class PlaylistImportIn(BaseModel):
    url: str
    name: str | None = None


class SaveQueueIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    include_current: bool = False


class ScheduleItem(BaseModel):
    type: Literal["track", "playlist", "search"]
    targetId: str | None = None
    searchQuery: str | None = None
    # Optional range for track/search items: skip an intro (start only) or play just a portion (start + end).
    start: float | None = Field(default=None, ge=0)
    end: float | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def _check(self):
        if self.type == "search":
            if not (self.searchQuery or "").strip():
                raise ValueError("search items need searchQuery")
        elif not self.targetId:
            raise ValueError(f"{self.type} items need targetId")
        if self.type == "playlist" and (self.start is not None or self.end is not None):
            raise ValueError("playlist items use their entries' own clip ranges; start/end is not allowed")
        if self.end is not None and (self.start or 0) >= self.end:
            raise ValueError("end must be after start")
        return self


class ScheduleIn(BaseModel):
    name: str = ""
    enabled: bool = True
    time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    days: list[int] = Field(min_length=1)  # 0 = Monday ... 6 = Sunday
    duration_min: int = Field(gt=0, le=1440)
    volume: int | None = Field(default=None, ge=0, le=100)  # None = leave the volume as it is
    destination_id: str | None = None
    items: list[ScheduleItem] = Field(min_length=1)

    @model_validator(mode="after")
    def _days(self):
        if any(d < 0 or d > 6 for d in self.days):
            raise ValueError("days must be 0 (Mon) to 6 (Sun)")
        return self
