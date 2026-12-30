class PiPlayerError(Exception):
    status = 500


class NotFound(PiPlayerError):
    status = 404


class BadRequest(PiPlayerError):
    status = 400


class EngineError(PiPlayerError):
    status = 502


class MpvError(EngineError):
    status = 502


class YtdlpError(PiPlayerError):
    status = 502


class StreamRefused(PiPlayerError):
    """YouTube handed out a stream URL that it won't serve in full; resolve a new one."""
    status = 502


class AudioError(PiPlayerError):
    status = 409


class PlayerError(PiPlayerError):
    status = 409
