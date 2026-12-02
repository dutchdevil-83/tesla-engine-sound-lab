# Implementation and acceptance matrix

The portal's **Testen** page reads the issue, requirement, implementation, automated test and evidence columns directly from the [canonical issue matrix](../../data/issues.json). The [task register](../../data/tasks.json) links the corresponding work to each live issue. T-029 / MOB-01 tracks mobile acceptance. Physical sign-off requires attached observations, equipment revisions, restore evidence where applicable, the tester and authorization under the corresponding issue.

## Baseline audit

The original working tree was clean at `a946a9ddeca913fdac0a6e3ea5937cdb73e8a479`. Remote main matched the checkout. The other remote branch was `fix/issue-13-low-allocation-audio`; PR #14 merged its reusable buffer and bench changes. The five Python voices and interactive portal existed. The drive route, browser audio engine and offline release cache were absent. Reviewed all issues including #15, ten open phase milestones, the single merged PR, workflows, canonical data, software, portal and engineering documentation. The hosted Pages shell returned HTTP 200 on 2026-12-01.

Base main CI run 41257671152 and Pages run 41257671189 succeeded. The later automated minimatch update run 41525651372 failed. The Dependabot alerts endpoint returned HTTP 403 to this integration. The lockfile audit is independently reproducible from npm. Milestones remain open pending their exit criteria. [CI history](https://github.com/dutchdevil-83/tesla-engine-sound-lab/actions)

## Reading the evidence

A checked local task records personal progress. Branch tests establish software verification. Hardware and installation outcomes require measurements and qualified approval. Release status follows an authorized merge and deployment. The published baseline remains independently distinguishable from a local preview using its build or commit ID.

| Issue | Requirement | Implemented and tested in software | Remaining evidence or disposition |
|---|---|---|---|
| [#1](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/1) | REQ-AUD-001, REQ-DSP-001 | ADR-002 and installer mixing protocol. Review routing, backup, optical input and independent mute. | **Dependent on hardware**. Baseline restore, continuous Tesla alerts and isolated digital volume. |
| [#2](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/2) | REQ-S3XY-001 | Commander mock and vendor protocol review. Invalid, missing and stale normalized samples. | **Dependent on hardware**. Simultaneous Dash and receiver across reconnects; packet timing. |
| [#3](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/3) | REQ-CAN-001 | Receive-only design and normalized adapter boundary. Fixture units, bounds and absence of transport writes. | **Dependent on external information**. Exact build-specific mappings, passive interface review and measured signal rates. |
| [#4](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/4) | REQ-OFF-001 | Pi bench setup and runtime counters. Offline render, PCM equivalence, timing reports. | **Dependent on hardware**. Actual Pi revision, HAT revision, ALSA format and HELIX optical lock. |
| [#5](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/5) | REQ-PWR-001 | Vehicle power design and safe shutdown requirements. State and failure review; bench image procedure. | **Requires explicit authorization**. Installer-approved supply, transients, sleep draw and power-loss recovery. |
| [#6](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/6) | REQ-COM-001 | Speaker matrix and 20 commissioning steps. Portal backup/restore and input validation. | **Requires explicit authorization**. Verified woofer and tweeter routing, protection, calibration and warning audio. |
| [#7](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/7) | REQ-OFF-001, REQ-SAF-001 | Five original voices and desktop engine. Offline render, profile tests, stale-input mute, equivalent stereo PCM. | **Dependent on hardware**. Listening acceptance, target load, underruns and optical playback. |
| [#8](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/8) | REQ-LAT-001 | Runtime timing instrumentation and common-clock measurement plan. Block compute and scheduling benchmarks. | **Dependent on hardware**. Accelerator-to-acoustic latency distribution on installed system. |
| [#9](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/9) | REQ-SEC-001 | Patched npm dependency graph. Clean npm ci, full audit and unchanged high-severity gate. | **Completed with verifiable evidence**. Software only. |
| [#10](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/10) | REQ-WEB-001 | Hash routes, mobile dashboard and labelled controls. Browser navigation, responsive layouts and import/export. | **Software verification pending**. Verify branch changes on Pages following authorized deployment. |
| [#11](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/11) | REQ-BOM-001 | Editable dated BOM, sourcing and cost totals. BOM quantity/price validation, persistence and CSV. | **Dependent on hardware**. Exact revisions, compatibility decision, procurement approval. |
| [#12](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/12) | REQ-COM-001 | Versioned commissioning and channel records. Legacy backup migration and local export/import. | **Requires explicit authorization**. Installer review, acquired measurements, preset restore and warning test. |
| [#13](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/13) | REQ-SAF-001, REQ-LAT-001 | PR #14 reusable PCM buffer and bench tools. Compare PCM and A/B timings to pinned baseline. | **Dependent on hardware**. Target sustained callback timing, temperatures and measured underflows. |
| [#15](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/15) | REQ-MOB-001 | GPS Automatic, Manual, Simulation, Replay and cached mobile app. GPS, motion, audio, browser lifecycle, offline and layout regressions. | **Dependent on hardware**. Physical iOS Safari, installed iOS web app and Android Chrome acceptance. |

[Mobile setup and real-device procedure](mobile-acceptance.md) · [Software verification record](implementation-evidence.md) · [Pi 4 bench](pi4-bench-image-and-audio-setup.md) · [Physical commissioning](../helix-dsp/commissioning-checklist.md)
