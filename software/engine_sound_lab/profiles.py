"""Original procedural sound profiles; no recorded or proprietary assets."""

import json
from dataclasses import dataclass
from importlib.resources import files


@dataclass(frozen=True)
class EngineProfile:
    id: str
    label: str
    cylinders: int
    idle_rpm: float
    redline_rpm: float
    harmonic_2: float
    harmonic_3: float
    resonance_hz: float
    turbo_mix: float


_spec = json.loads(files(__package__).joinpath("profiles.v1.json").read_text(encoding="utf-8"))
PROFILE_VERSION = _spec["version"]
PROFILES = {entry["id"]: EngineProfile(**entry) for entry in _spec["profiles"]}
