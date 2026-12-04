"""Local, receive-only sources. All sample timestamps use the render clock in seconds."""

import json
import math
from bisect import bisect_right
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Protocol

from .telemetry import Telemetry, synthetic_telemetry


@dataclass(frozen=True)
class SourceCapabilities:
    name: str
    provenance: str
    fields: tuple[str, ...] = ("pedal", "speed_kph")


class TelemetrySource(Protocol):
    capabilities: SourceCapabilities

    def sample(self, elapsed: float, now: float) -> Telemetry | None:
        """Return the latest observation with its acquisition time, or None."""
        ...


class SyntheticTelemetrySource:
    capabilities = SourceCapabilities("synthetic", "generated")

    def sample(self, elapsed: float, now: float) -> Telemetry:
        return synthetic_telemetry(elapsed, now)


class ReplayTelemetrySource:
    """Immutable time-series in relative seconds. No interpolation or clock refresh."""
    capabilities = SourceCapabilities("replay", "local fixture")

    def __init__(self, rows: list):
        if not isinstance(rows, list) or not 1 <= len(rows) <= 100_000:
            raise ValueError("Replay requires 1–100000 samples.")
        times = []
        values = []
        for row in rows:
            if not isinstance(row, dict) or set(row) != {"elapsed_s", "speed_kph", "pedal"}:
                raise ValueError("Each sample must have only elapsed_s, speed_kph and pedal.")
            timestamp = row["elapsed_s"]
            if (type(timestamp) not in (int, float) or not 0 <= timestamp <= 86400
                    or times and timestamp <= times[-1]):
                raise ValueError("Replay timestamps must increase in the range 0–86400 seconds.")
            times.append(timestamp)
            signal = Telemetry(row["pedal"], row["speed_kph"], timestamp)
            values.append(signal if signal.valid_at(timestamp, .25) else None)
        self._times = tuple(times)
        self._values = tuple(values)

    @classmethod
    def load(cls, path: Path):
        with path.open("rb") as source:
            data = source.read(8 * 1024 * 1024 + 1)
        if len(data) > 8 * 1024 * 1024:
            raise ValueError("Replay file exceeds 8 MiB.")
        trace = json.loads(data)
        if (not isinstance(trace, dict) or set(trace) != {"version", "samples"}
                or type(trace["version"]) is not int or trace["version"] != 1):
            raise ValueError("Expected replay format version 1 with a samples array.")
        return cls(trace["samples"])

    def sample(self, elapsed: float, now: float) -> Telemetry | None:
        index = bisect_right(self._times, elapsed) - 1
        if index < 0:
            return None
        signal = self._values[index]
        if signal is None:
            return None
        return Telemetry(signal.pedal, signal.speed_kph, now - (elapsed - signal.timestamp))


class CommanderTelemetrySource(ReplayTelemetrySource):
    """Deterministic mock of a normalized receiver with a missed update and reconnection."""
    capabilities = SourceCapabilities("commander-mock", "generated mock")

    def __init__(self):
        # Fictional 10 Hz trace with a deliberate gap. No packet format or frequency inferred.
        rows = []
        for i in range(600):
            if 1 <= i % 100 <= 10:
                continue
            t = i / 10
            signal = synthetic_telemetry(t, t)
            rows.append({"elapsed_s": t, "pedal": signal.pedal, "speed_kph": signal.speed_kph})
        super().__init__(rows)


class ReadOnlyCanTelemetrySource:
    """Adapter boundary for an external, already decoded, nonblocking observation reader."""
    capabilities = SourceCapabilities("passive-reader", "supplied decoded observations")

    def __init__(self, latest_observation: Callable[[], Telemetry | None]):
        self._latest = latest_observation
        self._last_stamp = -math.inf

    def sample(self, elapsed: float, now: float) -> Telemetry | None:
        try:
            signal = self._latest()
        except OSError:
            # Receiver disconnect or nonblocking poll timeout: the renderer fades
            # while the next poll can accept a fresh observation.
            return None
        if (not isinstance(signal, Telemetry) or not signal.valid_at(now, .25)
                or signal.timestamp < self._last_stamp):
            return None
        self._last_stamp = signal.timestamp
        return signal
