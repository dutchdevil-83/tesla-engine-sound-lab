"""Read-only input contracts exercised through the normal rendering path."""

import io
import json
import tempfile
import unittest
import wave
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import Mock, patch

from engine_sound_lab.cli import main
from engine_sound_lab.profiles import PROFILES
from engine_sound_lab.runtime import benchmark, benchmark_paced, play_synthetic
from engine_sound_lab.sources import (
    CommanderTelemetrySource, ReadOnlyCanTelemetrySource,
    ReplayTelemetrySource, SyntheticTelemetrySource,
)
from engine_sound_lab.telemetry import Telemetry, synthetic_telemetry


def row(t, pedal=.7, speed=70):
    return {"elapsed_s": t, "pedal": pedal, "speed_kph": speed}


class SourceTests(unittest.TestCase):
    def test_synthetic_source_api_matches_existing_function(self):
        source = SyntheticTelemetrySource()
        self.assertEqual(source.sample(4, 1000), synthetic_telemetry(4, 1000))

    def test_replay_acquisition_time_is_never_refreshed_by_polling(self):
        source = ReplayTelemetrySource([row(.25), row(.75)])
        self.assertIsNone(source.sample(0, 100))
        self.assertEqual(source.sample(.25, 100.25).timestamp, 100.25)
        self.assertEqual(source.sample(.6, 100.6).timestamp, 100.25)
        self.assertFalse(source.sample(.6, 100.6).valid_at(100.6, .25))
        self.assertTrue(source.sample(.75, 100.75).valid_at(100.75, .25))
        self.assertFalse(source.sample(1.5, 101.5).valid_at(101.5, .25))

    def test_bad_values_are_explicit_missing_observations(self):
        for value in (True, None, "1", float("nan"), 10 ** 400):
            with self.subTest(value=value):
                source = ReplayTelemetrySource([row(0), row(.5, pedal=value)])
                self.assertIsNone(source.sample(.5, 1200))
                self.assertFalse(Telemetry(value, 70, 0).valid_at(0, .25))

    def test_private_fields_and_bad_time_order_rejected(self):
        for rows in ([{**row(0), "lat": 0}], [row(.3), row(.2)], [row(True)], [row(float("nan"))], []):
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                ReplayTelemetrySource(rows)

    def test_replay_starvation_recovery_invalid_and_eof_through_wav_cli(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "trace.json"
            wav = Path(directory) / "result.wav"
            trace = {"version": 1, "samples": [row(0), row(1), row(1.2, pedal=True), row(1.8)]}
            path.write_text(json.dumps(trace))
            with redirect_stdout(io.StringIO()):
                self.assertEqual(main(["render", "--source", "replay", "--replay-file", str(path),
                                       "--seconds", "3", "--output", str(wav)]), 0)
            with wave.open(str(wav)) as output:
                for t, audible in [(0.1, True), (.8, False), (1.1, True),
                                   (1.6, False), (1.9, True), (2.5, False)]:
                    output.setpos(round(t * output.getframerate()))
                    self.assertEqual(any(output.readframes(500)), audible, t)

    def test_cli_rejects_replay_without_file_or_wrong_source_before_render(self):
        with redirect_stderr(io.StringIO()):
            for args in (["--source", "replay"], ["--replay-file", "unused"]):
                self.assertEqual(main(["render", "--output", "unused.wav", *args]), 1)

    def test_mock_commander_loss_and_recovery(self):
        source = CommanderTelemetrySource()
        self.assertTrue(source.sample(0, 0).valid_at(0, .25))
        self.assertFalse(source.sample(.5, .5).valid_at(.5, .25))
        self.assertTrue(source.sample(1.1, 1.1).valid_at(1.1, .25))
        self.assertEqual(source.capabilities.provenance, "generated mock")

    def test_receive_only_reader_preserves_clock_and_rejects_reordered_input(self):
        samples = iter([Telemetry(.5, 50, 20), Telemetry(.3, 10, 19.98), None,
                        Telemetry(.5, 20, 19), Telemetry(.5, 20, 30), Telemetry(.3, 10, 20.1)])
        reader = ReadOnlyCanTelemetrySource(lambda: next(samples))
        self.assertEqual(reader.sample(0, 20).timestamp, 20)
        for _ in range(4):
            self.assertIsNone(reader.sample(.05, 20.05))
        self.assertEqual(reader.sample(.1, 20.1).speed_kph, 10)

    def test_disconnected_reader_requests_silence_and_recovers_on_a_fresh_fix(self):
        signal = Telemetry(.3, 10, 201)
        source = ReadOnlyCanTelemetrySource(Mock(side_effect=[ConnectionResetError(), signal]))
        self.assertIsNone(source.sample(0, 200))
        self.assertIs(source.sample(1, 201), signal)

    def test_bench_runners_read_configured_source(self):
        source = SyntheticTelemetrySource()
        with patch.object(source, "sample", wraps=source.sample) as observed:
            benchmark(PROFILES["v12"], blocks=2, source=source)
            benchmark_paced(PROFILES["v12"], blocks=3, warmup_blocks=1, source=source)
            self.assertEqual(observed.call_count, 6)

    def test_endurance_requires_explicit_opt_in_and_is_bounded(self):
        for duration, option in [(61, False), (1801, True)]:
            with self.assertRaises(ValueError):
                play_synthetic(PROFILES["v12"], duration, 0, endurance=option)
        with patch("engine_sound_lab.cli.play_synthetic", return_value={}) as play, redirect_stdout(io.StringIO()):
            self.assertEqual(main(["play", "--bench-minutes", "30"]), 0)
            self.assertEqual(play.call_args.args[1], 1800)
            self.assertTrue(play.call_args.kwargs["endurance"])

    def test_endurance_observations_are_conditional_and_paced(self):
        from engine_sound_lab.health import BenchHealth
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            zone = root / "thermal_zone0"
            zone.mkdir()
            (zone / "type").write_text("cpu-thermal\n")
            temp = zone / "temp"
            temp.write_text("51000")
            status = root / "status"
            status.write_text("VmRSS:  2000 kB\n")
            with patch("engine_sound_lab.health.time.monotonic", side_effect=[100, 110]), \
                 patch("engine_sound_lab.health.time.process_time", side_effect=[1, 3]):
                monitor = BenchHealth(root, status)
                monitor.sample(100)
                temp.write_text("59000")
                monitor.sample(101)
                self.assertEqual(monitor.summary["cpu_temperature_peak_sampled_c"], 51)
                status.write_text("VmRSS:  1990 kB\n")
                monitor.sample(105)
                self.assertEqual(monitor.finish(), {
                    "cpu_temperature_peak_sampled_c": 59, "process_cpu_core_percent": 20,
                    "rss_first_kib": 2000, "rss_peak_sampled_kib": 2000, "rss_latest_kib": 1990})
