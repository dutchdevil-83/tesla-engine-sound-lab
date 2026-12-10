# GPS-speed telemetry: synthetic failure and recovery tests

**Evidence date:** 2026-11-19
**Status:** Synthetic Python bench tests only. The separate browser GPS implementation is not exercised by this suite.
**Scope:** Existing EngineSynth / Telemetry boundary only. No Android, iOS, Tesla, CAN, HELIX or GPS provider calls.

The engine takes Telemetry(pedal, speed_kph, monotonic_timestamp), not coordinates or mobile location callbacks. These tests inject GPS-like speed readings at the existing telemetry boundary. Source failures (permission denied, provider disabled, background suspension) are represented as missing telemetry (None); this does not verify mobile OS behavior.

## Scenarios and acceptance conditions

| ID | Synthetic failure/recovery | Assertion |
| --- | --- | --- |
| GPSF-01 | No fix at startup, then fresh fix | Exact silence before first valid fix; sound resumes |
| GPSF-02 | Missing updates: permission/provider/background, then fresh fix | Fade to zero and recover |
| GPSF-03 | Frozen timestamp, then refreshed fix | Stale data mutes; fresh data unmutes |
| GPSF-04 | Fix expires inside one long audio block | Zero tail before block completes; subsequent recovery |
| GPSF-05 | Negative, >300, nonfinite or invalid-type speeds | Safe mute; normal speed restores |
| GPSF-06 | Invalid pedal, malformed/stale/future timestamps | Safe mute; valid control data restores |
| GPSF-07 | Large forward/backward monotonic-time discontinuity | Stale/future data mutes; new fix restores |
| GPSF-08 | Six cycles of dropouts/recovery on all five profiles | Each outage mutes; no permanently latched mute |
| GPSF-09 | Valid speed boundaries and virtual gear thresholds | Stereo PCM is bounded; recovers after dropout |
| GPSF-10 | Replay of an expired old fix | No sound until fresh timestamp |
| GPSF-11 | Mixed scripted failures/updates | Bit-for-bit reproducible audio |
| GPSF-12 | Reusable PCM output during failures | render_into exactly matches render; buffer reused |

All tests are deterministic and offline (Python standard library).

## Execute

From the repository's software directory:

```powershell
& {
    py -3 -m unittest discover -s tests -p 'test_gps_failure_recovery.py' -v
    if ($LASTEXITCODE -ne 0) { throw 'GPS failure/recovery suite failed' }
    py -3 -m unittest discover -s tests -v
    if ($LASTEXITCODE -ne 0) { throw 'Full engine test suite failed' }
}
```

Existing GitHub CI calls `python -m unittest discover -s tests -v` and will discover the new file.

## Parameters and limitations

For fast deterministic testing, sample rate is **8 kHz**, stale timeout **200 ms** and fade **50 ms**. Current production defaults are 48 kHz, stale timeout **250 ms** and fade **200 ms**. These are **test configuration values**, not proven mobile latency or automotive safety guarantees. The tests assert exact silence only *after* the configured fade has elapsed.

The following require a real GPS/mobile adapter and additional tests:

- GPS permissions, location-service toggling, background/foreground transitions, mobile sleep/wake, and recovery timing.
- Coordinates, accuracy estimates, speed units (m/s to km/h), heading, mock-location flags, GPS jumps, and stationary drift.
- Duplicate or out-of-order fixes **within** the accepted freshness window: Telemetry.valid_at presently checks age/range but not sequence.
- Mapping from GPS-only speed to a simulated accelerator-pedal value; no physical pedal exists in GPS data.
- Cellular connectivity issues (these Python tests do not use cellular connectivity or native GPS).
- Real audio callback underruns, Raspberry Pi performance, end-to-end acoustic latency, and installed vehicle/HELIX operation.

**Do not infer that a mobile implementation passes from this synthetic audio test suite.** See [test source](../../software/tests/test_gps_failure_recovery.py) and [phase-1 evidence](bench-phase-1.md).
