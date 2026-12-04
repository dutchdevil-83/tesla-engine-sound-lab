# Motion and virtual drivetrain

The drive dashboard uses a browser-only motion interface. GPS Automatic supplies a phone speed observation or a displacement estimate. Replay and Simulation provide local fixture values. The drivetrain accepts speed in m/s and acceleration in m/s². Its RPM, displayed gear and throttle fraction are virtual instrument readings. None of these modes can observe accelerator position, drive torque, regen or vehicle gear.

| Source | Available motion | Time and validation | Access |
|---|---|---|---|
| Phone GPS | Native speed where supplied, otherwise displacement/time. Longitudinal acceleration is estimated from successive speed observations. | Phone epoch-millisecond fix timestamps. Each fix expires 4.5 s after acquisition. | Explicit Start engine, secure origin and browser permission. Only one accepted position is held in memory. |
| Simulation | Interpolated speed and segment acceleration on a 43 s idle/acceleration/cruise/braking loop. | Session-relative playback time. | Local, generated. |
| Replay | Interpolated speed and segment acceleration on a separate 62 s stop-and-go fixture. | Each pair contains elapsed seconds and km/h. Deterministic at a given playback time and configuration. | Hand-authored test trace with no coordinates or personal timestamps. |
| Manual | Passenger-set virtual throttle, gear and RPM. The dashboard calculates the corresponding virtual road speed. | No location samples. | Foreground controls. |

These interfaces stay inside the browser. The embedded Python runtime has its own source contract. A phone session cannot transmit telemetry to the Pi or validate the accelerator-to-audio latency target.

## Location sampling

Request a high-accuracy watch with no cached positions. The phone controls its actual update rate. Accept only finite coordinates within latitude/longitude bounds, horizontal accuracy of 0–35 m, a finite timestamp inside the freshness window and monotonic sample times. The user sees the horizontal position accuracy in metres. The platform supplies no comparable uncertainty for the speed estimate.

Reject negative, nonfinite or greater-than-83.4 m/s speeds. A missing speed can be recovered after two fixes at least 250 ms apart. Great-circle displacement inside the larger of the two accuracy radii counts as zero. This deadband can suppress slow movement in low-accuracy conditions. Reject impossible displacements using the two accuracy radii, elapsed time, the speed ceiling and available speed observations. Reject speed changes beyond 13 m/s² acceleration or 18 m/s² deceleration with a 1 m/s allowance for quantization/noise. The numerical limits are heuristics for the simulator. Phone hardware acceptance must exercise them on real devices.

Smooth speed and estimated acceleration with a time-aware first-order filter (0.7 s time constant). An accepted zero remains zero immediately. After a gap of 4.5 s, the next native speed starts a new baseline, and displacement mode requires another fix. Invalid, stale or unavailable data yield null motion and request silence. Valid stationary data sustain idle. Clear the watch, timeout and last fix on stop. No path, coordinate, raw timestamp or location history enters settings, the application cache or an HTTP request from the simulator.

## Engine behavior

Wheel RPM = speed × 60 / wheel circumference. Multiply by selected gear and final-drive ratios for coupled shaft RPM. Floor it at the configured idle and cap it at the profile redline. Smooth the shaft response with an exponential ramp. Upshifts depend on the configurable redline fraction and acceleration. Downshifts use a lower threshold and avoid over-revving the next gear. A 750 ms hold reduces hunting, a 200 ms shift transient removes load, and a faster RPM ramp simulates rev matching on downshifts.

A small speed-dependent cruise load plus an acceleration term sets virtual throttle. Braking reduces load toward zero. Throttle sensitivity and braking intensity are independently adjustable. The voice uses RPM and virtual load to shape harmonics and turbo behavior. Manual RPM and gear controls bypass automatic gearing. These mappings are listening controls and are independent of any calibration for this Tesla.

## Reproduce the model tests

From `web/`, run `npm test -- src/drive/gps.test.ts src/drive/model.test.ts`. Synthetic fixtures cover timestamp and accuracy bounds, plausible acceleration, displaced and noisy positions, speed spikes, stale deadlines, stationary recovery, permission failure, cleanup, automatic up/downshifts, cruise stability, RPM limiting and deterministic replay. Physical mobile acceptance is tracked in [issue #15](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/15).
