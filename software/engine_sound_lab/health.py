"""Five-second Linux bench readings taken on the foreground thread."""

from pathlib import Path
import time


class BenchHealth:
    def __init__(self, thermal=Path("/sys/class/thermal"), status=Path("/proc/self/status")):
        self._status = status
        self._temperature = None
        for zone in thermal.glob("thermal_zone*"):
            try:
                if zone.joinpath("type").read_text().strip() in {"cpu-thermal", "cpu_thermal"}:
                    self._temperature = zone / "temp"
                    break
            except OSError:
                continue
        self._start = time.monotonic()
        self._cpu_start = time.process_time()
        self._next = self._start
        self.summary: dict[str, int | float] = {}

    def sample(self, now: float) -> None:
        if now < self._next:
            return
        self._next = now + 5.0
        try:
            for line in self._status.read_text().splitlines():
                if line.startswith("VmRSS:"):
                    rss = int(line.split()[1])
                    self.summary.setdefault("rss_first_kib", rss)
                    self.summary["rss_latest_kib"] = rss
                    self.summary["rss_peak_sampled_kib"] = max(self.summary.get("rss_peak_sampled_kib", rss), rss)
                    break
        except (OSError, ValueError, IndexError):
            pass
        if self._temperature:
            try:
                celsius = int(self._temperature.read_text().strip()) / 1000
                self.summary["cpu_temperature_peak_sampled_c"] = max(
                    self.summary.get("cpu_temperature_peak_sampled_c", celsius), celsius)
            except (OSError, ValueError):
                pass

    def finish(self) -> dict[str, int | float]:
        elapsed = time.monotonic() - self._start
        if elapsed > 0:
            self.summary["process_cpu_core_percent"] = 100 * (time.process_time() - self._cpu_start) / elapsed
        return self.summary
