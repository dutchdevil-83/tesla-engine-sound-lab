"""Synthetic loss/recovery tests at the GPS-speed-to-audio telemetry boundary.

These tests exercise the real EngineSynth with GPS-like speed updates injected as
Telemetry. They deliberately do NOT claim to exercise an Android/iOS GPS provider,
permissions, coordinate parsing, a GPS-to-pedal adapter, or vehicle hardware.
"""

import array
import math
import sys
import unittest

from engine_sound_lab.profiles import PROFILES
from engine_sound_lab.synth import EngineSynth
from engine_sound_lab.telemetry import Telemetry

RATE = 8000
BLOCK = 400             # 50 ms at 8 kHz (fast deterministic tests)
FADE = 0.05             # 50 ms synthetic fade, not a mobile requirement
STALE = 0.20            # 200 ms synthetic freshness threshold


def engine_for(profile, *, volume=0.18):
    return EngineSynth(profile, sample_rate=RATE, volume=volume,
                       stale_after=STALE, fade_seconds=FADE)


def gps_speed_fix(now, speed_kph=40.0, pedal=0.4):
    """Represent a valid GPS-derived speed AFTER a future adapter validates it."""
    return Telemetry(pedal=pedal, speed_kph=speed_kph, timestamp=now)


def pcm_samples(pcm):
    result = array.array("h")
    result.frombytes(pcm)
    if sys.byteorder != "little":
        result.byteswap()
    return result


def drain_to_silence(engine, bad_signal, now):
    """Two 50-ms blocks accommodate rounding at the exact fade boundary."""
    engine.render(bad_signal, now, BLOCK)
    return engine.render(bad_signal, now + BLOCK / RATE, BLOCK)


class SyntheticGpsFailureRecoveryTests(unittest.TestCase):
    def assert_audio(self, data, volume=0.18):
        decoded = pcm_samples(data)
        self.assertEqual(len(data) % 4, 0)
        self.assertGreater(max(map(abs, decoded)), 0)
        self.assertLessEqual(max(map(abs, decoded)), round(volume * 32767))
        self.assertEqual(decoded[::2], decoded[1::2])  # expected dual-mono PCM

    def assert_silence(self, data):
        self.assertEqual(data, bytes(len(data)))

    def test_gpsf01_cold_start_silent_until_first_fresh_fix(self):
        for profile in PROFILES.values():
            with self.subTest(profile=profile.id):
                engine = engine_for(profile)
                self.assert_silence(engine.render(None, 1.0, BLOCK))
                self.assertFalse(engine.valid)
                self.assert_audio(engine.render(gps_speed_fix(1.05), 1.05, BLOCK))
                self.assertTrue(engine.valid)

    def test_gpsf02_missing_updates_permission_provider_and_background(self):
        # Source failure reasons map to None until an actual mobile adapter exists.
        for reason in ("permission revoked", "provider disabled",
                       "app backgrounded", "location callback stopped"):
            with self.subTest(source_failure=reason):
                engine = engine_for(PROFILES["v8_na"])
                self.assert_audio(engine.render(gps_speed_fix(2.0), 2.0, BLOCK))
                self.assert_silence(drain_to_silence(engine, None, 2.05))
                self.assertFalse(engine.valid)
                self.assert_audio(engine.render(gps_speed_fix(2.20), 2.20, BLOCK))
                self.assertTrue(engine.valid)

    def test_gpsf03_frozen_gps_fix_expires_and_new_fix_restores_output(self):
        engine = engine_for(PROFILES["inline_six"])
        frozen = gps_speed_fix(5.0, speed_kph=70.0)
        self.assert_audio(engine.render(frozen, 5.0, BLOCK))
        self.assert_audio(engine.render(frozen, 5.10, BLOCK))
        self.assert_silence(drain_to_silence(engine, frozen, 5.25))
        self.assertFalse(engine.valid)
        self.assert_audio(engine.render(gps_speed_fix(5.40, 71.0), 5.40, BLOCK))
        self.assertTrue(engine.valid)

    def test_gpsf04_expiration_mid_audio_block_mutes_inside_block(self):
        engine = EngineSynth(PROFILES["i5_turbo"], sample_rate=RATE, volume=0.18,
                             stale_after=0.10, fade_seconds=FADE)
        output = pcm_samples(engine.render(gps_speed_fix(6.0, 60.0),
                                           6.0, 2400))  # 300 ms
        self.assertGreater(max(map(abs, output[:1600])), 0)
        self.assertEqual(set(output[-1600:]), {0})
        self.assertFalse(engine.valid)
        self.assert_audio(engine.render(gps_speed_fix(6.30, 61.0),
                                        6.30, BLOCK))

    def test_gpsf05_invalid_gps_derived_speeds_fail_closed_then_recover(self):
        invalid_speeds = (-0.01, 300.01, math.nan, math.inf,
                          -math.inf, None, "bad speed")
        for speed in invalid_speeds:
            with self.subTest(speed=repr(speed)):
                engine = engine_for(PROFILES["v8_turbo"])
                self.assert_audio(engine.render(gps_speed_fix(7.0), 7.0, BLOCK))
                bad = Telemetry(0.4, speed, 7.05)
                self.assert_silence(drain_to_silence(engine, bad, 7.05))
                self.assertFalse(engine.valid)
                self.assert_audio(engine.render(gps_speed_fix(7.20), 7.20, BLOCK))
                self.assertTrue(engine.valid)

    def test_gpsf06_invalid_control_values_and_timestamps_recover(self):
        bad_signals = (
            Telemetry(math.nan, 40, 8.05),
            Telemetry(-0.1, 40, 8.05),
            Telemetry(1.1, 40, 8.05),
            Telemetry(0.4, 40, math.nan),
            Telemetry(0.4, 40, math.inf),
            Telemetry(0.4, 40, None),
            Telemetry(0.4, 40, "invalid"),
            Telemetry(0.4, 40, 8.40),  # future timestamp
            Telemetry(0.4, 40, 7.00),  # stale timestamp
        )
        for signal in bad_signals:
            with self.subTest(bad_signal=repr(signal)):
                engine = engine_for(PROFILES["v12"])
                self.assert_audio(engine.render(gps_speed_fix(8.0), 8.0, BLOCK))
                self.assert_silence(drain_to_silence(engine, signal, 8.05))
                self.assertFalse(engine.valid)
                self.assert_audio(engine.render(gps_speed_fix(8.20), 8.20, BLOCK))
                self.assertTrue(engine.valid)

    def test_gpsf07_clock_jump_fail_safe_then_monotonic_fix_recovers(self):
        engine = engine_for(PROFILES["i5_turbo"])
        self.assert_audio(engine.render(gps_speed_fix(10.0), 10.0, BLOCK))
        self.assert_silence(drain_to_silence(engine,
                                            gps_speed_fix(10.0), 15.0))
        self.assert_audio(engine.render(gps_speed_fix(15.2), 15.2, BLOCK))
        self.assert_silence(drain_to_silence(engine,
                                            gps_speed_fix(20.0), 15.3))
        self.assert_audio(engine.render(gps_speed_fix(15.5), 15.5, BLOCK))

    def test_gpsf08_repeated_short_and_long_dropouts_do_not_latch_mute(self):
        for profile in PROFILES.values():
            with self.subTest(profile=profile.id):
                engine = engine_for(profile)
                for cycle in range(6):
                    now = 20.0 + cycle
                    self.assert_audio(engine.render(gps_speed_fix(now, 75),
                                                    now, BLOCK))
                    # First 50-ms missing block initiates the fade.
                    engine.render(None, now + 0.05, BLOCK)
                    self.assert_silence(engine.render(None, now + 0.10, BLOCK))
                    self.assertFalse(engine.valid)
                    self.assert_audio(engine.render(gps_speed_fix(now + 0.20, 75),
                                                    now + 0.20, BLOCK))
                    self.assertTrue(engine.valid)
                self.assert_silence(drain_to_silence(engine, None, 27.0))

    def test_gpsf09_zero_speed_and_upper_valid_boundary_after_recovery(self):
        for speed in (0.0, 0.001, 25.0, 50.0, 80.0, 115.0, 155.0, 300.0):
            with self.subTest(speed_kph=speed):
                engine = engine_for(PROFILES["v8_na"], volume=0.5)
                self.assert_audio(engine.render(gps_speed_fix(30.0, speed),
                                                30.0, BLOCK), volume=0.5)
                self.assert_silence(drain_to_silence(engine, None, 30.05))
                self.assert_audio(engine.render(gps_speed_fix(30.20, speed),
                                                30.20, BLOCK), volume=0.5)

    def test_gpsf10_replay_of_expired_fix_must_not_resume_audio(self):
        engine = engine_for(PROFILES["inline_six"])
        original = gps_speed_fix(50.0, 55.0)
        self.assert_audio(engine.render(original, 50.0, BLOCK))
        self.assert_silence(drain_to_silence(engine, original, 51.0))
        self.assert_silence(engine.render(original, 51.20, BLOCK))
        self.assertFalse(engine.valid)
        self.assert_audio(engine.render(gps_speed_fix(51.25, 55.0),
                                        51.25, BLOCK))
        self.assertTrue(engine.valid)

    def test_gpsf11_failure_recovery_script_is_bitwise_reproducible(self):
        schedule = (
            (0.00, gps_speed_fix(0.00, 0)),
            (0.05, gps_speed_fix(0.05, 30)),
            (0.10, None),
            (0.15, None),
            (0.20, gps_speed_fix(0.20, 50)),
            (0.25, Telemetry(0.4, math.nan, 0.25)),
            (0.30, None),
            (0.35, gps_speed_fix(0.35, 60)),
            (0.40, gps_speed_fix(0.00, 60)),
            (0.45, gps_speed_fix(0.45, 0)),
        )
        for profile in PROFILES.values():
            with self.subTest(profile=profile.id):
                def run():
                    synth = engine_for(profile)
                    return [synth.render(fix, at, BLOCK)
                            for at, fix in schedule]
                self.assertEqual(run(), run())

    def test_gpsf12_reusable_pcm_buffer_matches_bytes_api_across_failures(self):
        for profile in PROFILES.values():
            with self.subTest(profile=profile.id):
                old = engine_for(profile)
                optimized = engine_for(profile)
                buffer = bytearray(BLOCK * 4)
                buffer_id = id(buffer)
                for i in range(48):
                    now = 60.0 + i * BLOCK / RATE
                    mode = i % 8
                    if mode in (4, 5):
                        fix = None
                    elif mode == 6:
                        fix = Telemetry(0.4, math.inf, now)
                    elif mode == 7:
                        fix = gps_speed_fix(now - 1.0)
                    else:
                        fix = gps_speed_fix(now, (i * 13) % 150)
                    expected = old.render(fix, now, BLOCK)
                    optimized.render_into(fix, now, BLOCK, buffer)
                    self.assertEqual(expected, bytes(buffer))
                    self.assertEqual(id(buffer), buffer_id)
                self.assertEqual((old.valid, old.envelope, old.rpm),
                                 (optimized.valid, optimized.envelope, optimized.rpm))


if __name__ == "__main__":
    unittest.main()
