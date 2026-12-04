# Engine Sound Lab — phase 1 bench prototype

The engine generates original procedural sound from local synthetic signals, normalized replay traces or a mock Commander source. It can render a WAV file, benchmark synthesis blocks, or play the simulation on a local PortAudio output. There is no CAN, network, Tesla, Commander, DSP control or vehicle integration in this phase.

The output is a design prototype: profiles and virtual gearing are fictional sound-design parameters, not verified engine simulations. The lower-allocation callback still executes Python and can allocate bookkeeping objects; this is **not yet a hard-real-time or automotive-qualified implementation**. Pi performance, ALSA/optical compatibility, underruns, and accelerator-to-speaker latency remain unmeasured.

## Requirements

- Python 3.10 or newer. Offline WAV rendering, tests and benchmarking use only the standard library.
- Optional local playback: `sounddevice` 0.5.x and a working PortAudio output device. Installing this dependency requires a package source; normal playback uses no network.
- Start with your computer's output volume low. Do not connect this prototype to installed vehicle hardware without separate authorization.

## Windows quick start

Run from the existing checkout on **DESKTOP**. The render command creates a new file and refuses to overwrite an existing one.

```powershell
& {
    $projectPath = 'X:\dev\repos\personal\tesla-engine-sound-lab\software'
    if (-not (Test-Path -LiteralPath $projectPath)) { throw "Project folder not found: $projectPath" }
    Set-Location -LiteralPath $projectPath
    py -3 -m engine_sound_lab profiles
    py -3 -m engine_sound_lab render --profile i5_turbo --seconds 12 --output 'D:\Downloads\TeslaEngineSoundLab-i5-demo.wav'
    if ($LASTEXITCODE -ne 0) { throw 'WAV rendering failed; inspect the error above.' }
}
```

Expected result: a 48 kHz, 16-bit stereo WAV at the specified location. If it already exists, choose another filename; no existing file is overwritten.

## Optional playback on the local computer

```powershell
& {
    $projectPath = 'X:\dev\repos\personal\tesla-engine-sound-lab\software'
    if (-not (Test-Path -LiteralPath $projectPath)) { throw "Project folder not found: $projectPath" }
    Set-Location -LiteralPath $projectPath
    py -3 -m venv .venv
    if ($LASTEXITCODE -ne 0) { throw 'Virtual environment creation failed.' }
    & '.\.venv\Scripts\python.exe' -m pip install '.[audio]'
    if ($LASTEXITCODE -ne 0) { throw 'Optional audio dependency installation failed.' }
    & '.\.venv\Scripts\python.exe' -m sounddevice
    & '.\.venv\Scripts\python.exe' -m engine_sound_lab play --profile i5_turbo --seconds 12 --volume 0.10
    if ($LASTEXITCODE -ne 0) { throw 'Playback failed; check the selected audio device and PortAudio.' }
}
```

Use `--device "device name"` with `play` to choose a listed output. No sound will play until `play` is explicitly invoked. The `--volume` range is 0–0.5; it does not replace safe hardware gain control.

## Telemetry sources

`render`, `play` and `benchmark` all take `--source synthetic|replay|commander-mock`. The default synthetic source retains the original demonstration cycle. Embedded Python users can supply a `TelemetrySource` to the same functions using the optional `source=` keyword. The renderer consumes normalized observations independently of the source.

| Python source | Capabilities and clock |
|---|---|
| SyntheticTelemetrySource | Generates a demonstration pedal fraction and speed in km/h at the supplied logical time. |
| ReplayTelemetrySource | Replays local relative acquisition timestamps. Repeated polls retain the original age. A trace ends when the final sample expires. |
| CommanderTelemetrySource | Fictional 10 Hz mock with a repeatable gap and reconnection. No network or vendor packet decoder. |
| ReadOnlyCanTelemetrySource | Polls a supplied nonblocking reader for a decoded observation. Drops invalid, stale or old timestamps. An I/O error produces missing data, and the next valid observation can recover. Physical receive-only transport, signal mapping and packet timing remain open. |
| GPS on phone | Implemented separately in the browser. Phone speed and estimated acceleration drive virtual load; actual pedal remains unknown. |

Each Python source exposes its name, provenance and field names through `capabilities`. Speed must be finite and in 0–300 km/h, pedal must be 0–1 and the observation timestamp must be fresh on the supplied seconds clock. The default freshness window is 250 ms and the full-scale fade duration is 200 ms. An unavailable observation is `None`. Paired pressure/torque fields, position, bulk diagnostic packets and identifiers are outside the replay schema.

For example, save this invented, location-free fixture as `trace.json`. Its gap intentionally exercises the stale-data fade.

```json
{"version":1,"samples":[
  {"elapsed_s":0.0,"speed_kph":0,"pedal":0.1},
  {"elapsed_s":0.1,"speed_kph":2,"pedal":0.3},
  {"elapsed_s":1.0,"speed_kph":8,"pedal":0.2}
]}
```

```sh
python -m engine_sound_lab render --source replay --replay-file trace.json --seconds 2 --output replay-demo.wav
python -m engine_sound_lab benchmark --source commander-mock --paced
```

Output stream interruption or callback failure terminates playback. After checking output selection and reducing test gain, explicitly start a fresh session. The source interface supports fresh data after a temporary gap while the output device remains active.

## Verification

```powershell
& {
    Set-Location -LiteralPath 'X:\dev\repos\personal\tesla-engine-sound-lab\software'
    py -3 -m unittest discover -s tests -v
    if ($LASTEXITCODE -ne 0) { throw 'Engine tests failed.' }
    py -3 -m engine_sound_lab benchmark --profile i5_turbo
    if ($LASTEXITCODE -ne 0) { throw 'Benchmark failed.' }
}
```

The default benchmark reports consecutive block synthesis time and missed 256-frame computation periods on the current computer. It excludes telemetry acquisition, operating-system scheduling, audio buffers, S/PDIF, HELIX processing and the speaker. It is **not** an end-to-end latency measurement.

## Lower-allocation callback and repeatable timing (issue #13)

`EngineSynth.render_into()` fills a reusable byte buffer directly; `render()` remains available. Playback polls the selected local source outside the PortAudio callback and captures bounded processing times, callback intervals and PortAudio `output_underflows` status flags. Callback error silence is preallocated. Invalid/stale input still fades to silence. **Python remains non-real-time.**

Run a paced simulation with no audio device and compare against the pinned phase-1 implementation without resetting or modifying your checkout:

```powershell
& {
    Set-Location -LiteralPath 'X:\dev\repos\personal\tesla-engine-sound-lab\software'
    py -3 -m engine_sound_lab benchmark --profile i5_turbo --paced --blocks 200 --warmup 50 --runs 4
    if ($LASTEXITCODE -ne 0) { throw 'Paced timing benchmark failed.' }
    py -3 tools/compare_synthesis.py --profiles i5_turbo v12 --paced --runs 4 --output 'D:\Downloads\Tesla-Issue13-Paced.json'
    if ($LASTEXITCODE -ne 0) { throw 'Baseline comparison failed.' }
}
```

`paced_deadline_misses` are **not** actual audio underruns. Real `output_underflows` require a PortAudio device playback test. A 12-second, low-volume Windows DirectSound headphone callback test was performed: 2,290 callbacks, 0 reported output underflows, 0 callback errors; listening confirmation is still pending. See [Windows audio evidence](../docs/testing/bench-phase-2-windows-audio-20261031.md). Raspberry Pi performance remains unverified. See [phase-2 synthesis evidence](../docs/testing/bench-phase-2.md) and [Pi 4 image and setup](../docs/testing/pi4-bench-image-and-audio-setup.md) for the remaining test gates.

## Safety behavior and limits

- Telemetry values require finite pedal (0–1), speed (0–300 km/h), and fresh timestamps on the same monotonic clock. Missing, future, invalid or stale input fades output to exact silence. Validity is checked within a block, not only at block boundaries.
- The output uses bounded 16-bit stereo PCM and a configurable limit capped at 0.5. It does not replace measured DSP limits, speaker protection or commissioning.
- The CLI opens no vehicle transport. The injected passive reader accepts already-decoded observations on the caller’s monotonic clock. The browser GPS path has its own source contract.
- `play` uses Python's callback and records reported output underflows. Its allocation and scheduling behavior must be redesigned or proven suitable on the actual Pi before vehicle deployment.

Profiles: `i5_turbo`, `inline_six`, `v8_na`, `v8_turbo`, `v12`. The versioned [profile specification](engine_sound_lab/profiles.v1.json) supplies both Python and browser constants. No recordings or third-party engine sound assets are included.

See [current Linux bench results](../docs/testing/offline-input-bench.md), [bench-phase-1.md](../docs/testing/bench-phase-1.md), [bench-phase-2.md](../docs/testing/bench-phase-2.md), [Pi 4 bench setup](../docs/testing/pi4-bench-image-and-audio-setup.md), and [issue #13](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/13) for evidence and remaining work.
