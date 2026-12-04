# Python desktop verification, 2 December 2026

**Result.** The 32 standard-library tests passed on Linux x86-64, Python 3.12.14. The CLI listed all five profiles. Deterministic WAV rendering exercised both fresh and missing replay data through the normal entry point. Every tested Python PCM block and synthesis state matched the pinned phase-1 reference. Physical Raspberry Pi, optical, Commander, phone and in-vehicle audio results require independent evidence.

## Source and fault coverage

The suite drives the normal render/benchmark interfaces with synthetic, replay and mock sources, checks malformed values including booleans, rejects unexpected replay fields and confirms that repeated polling preserves the original sample age. A file-render test checks transitions from audible PCM to exact silence and back across a gap, invalid value and end of trace. The decoded read-only adapter drops reordered samples and treats transient reader I/O failures as missing observations. Mocked callback tests distinguish reported PortAudio underflows from processing deadline misses and verify that a partially written buffer is silenced on failure. Optional thermal/RSS counters use fixture files and simulated clocks in these tests.

## Host results

The default CLI benchmark ran 200 consecutive blocks at 256 frames/48 kHz. Median compute time was **0.2031 ms**, p95 **0.2782 ms**, maximum **0.5917 ms**, with **0/200** over the 5.3333 ms period. The PCM checker compared 450 blocks per profile, 2,250 overall, including missing, invalid, future and stale observations. Equality covered 16-bit stereo output and RPM, load, phase, whine phase, filter state, envelope and validity. This equivalence applies to the two Python renderers.

For paired timing, each variant ran four times per profile in alternating order, 200 blocks per run after 50 warm-up blocks. The comparison used pinned reference commit `8bfbf74` and optimized synth blob `ac56eb8`. The current synth was unchanged from merged PR #14. Both variants imported the current profile and telemetry modules. Results were collected in a shared development workspace and the raw reports include the working-tree flag. Distribution columns below are the ranges of the four per-run p95 values.

| Mode | Profile | Renderer | p95 range, ms | Compute over budget / 800 | Paced deadline misses / 800 |
|---|---|---|---:|---:|---:|
| consecutive | i5_turbo | baseline | 0.352–0.380 | 0 | — |
| consecutive | i5_turbo | optimized | 0.294–0.338 | 0 | — |
| consecutive | v12 | baseline | 0.369–0.536 | 0 | — |
| consecutive | v12 | optimized | 0.254–0.810 | 0 | — |
| paced | i5_turbo | baseline | 0.551–7.792 | 26 | 297 |
| paced | i5_turbo | optimized | 0.435–4.280 | 15 | 198 |
| paced | v12 | baseline | 0.483–5.063 | 10 | 141 |
| paced | v12 | optimized | 0.425–1.116 | 5 | 154 |

Paced deadlines include scheduler wake lateness and processing time. No physical audio output was opened on this host. Device underflows, audible quality, acoustic latency and Pi thermal behavior remain open. Keep issue #13 open for target endurance and interruption evidence. [Raw consecutive results](desktop-ab-20261202-consecutive.json) · [Raw paced results](desktop-ab-20261202-paced.json) · [Pi bench procedure](pi4-bench-image-and-audio-setup.md)

## Reproduction

From a full-history checkout in `software/`, select new output filenames for the comparison tools.

```sh
python -m unittest discover -s tests -v
python -m engine_sound_lab profiles
python -m engine_sound_lab benchmark
python tools/verify_pcm_equivalence.py
python tools/compare_synthesis.py --profiles i5_turbo v12 --runs 4 --output consecutive.json
python tools/compare_synthesis.py --profiles i5_turbo v12 --runs 4 --paced --output paced.json
```
