/** Local motion contract shared by phone GPS, simulation and replay sources. */
export interface Motion {
  speedMps: number;
  accelerationMps2: number;
}
export interface DriveSettings {
  idleRpm: number;
  redlineRpm: number;
  gearRatios: readonly number[];
  finalDrive: number;
  wheelRadiusM: number;
  autoShift: boolean;
  revMatch: boolean;
  rpmResponsiveness: number;
  throttleSensitivity: number;
  engineBraking: number;
  shiftPoint: number;
}
export interface DriveFrame extends Motion {
  rpm: number;
  gear: number;
  load: number;
  overrun: boolean;
  shifting: boolean;
  limiter: boolean;
}
export const DEFAULT_DRIVE_SETTINGS: DriveSettings = {
  idleRpm: 800, redlineRpm: 7000, gearRatios: [3.8, 2.4, 1.7, 1.3, 1, 0.82],
  finalDrive: 3.6, wheelRadiusM: 0.32, autoShift: true, revMatch: true,
  rpmResponsiveness: 1, throttleSensitivity: 1, engineBraking: 1, shiftPoint: 0.68,
};
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
function effectiveSettings(options: Partial<DriveSettings>) {
  const s = { ...DEFAULT_DRIVE_SETTINGS, ...options };
  for (const key of ['idleRpm', 'redlineRpm', 'wheelRadiusM', 'finalDrive', 'rpmResponsiveness', 'throttleSensitivity', 'engineBraking', 'shiftPoint'] as const) {
    if (!Number.isFinite(s[key]) || s[key] <= 0) s[key] = DEFAULT_DRIVE_SETTINGS[key];
  }
  s.redlineRpm = Math.max(s.idleRpm + 1, s.redlineRpm);
  s.shiftPoint = clamp(s.shiftPoint, 0.45, 0.82);
  if (!s.gearRatios?.length || !s.gearRatios.every(r => Number.isFinite(r) && r > 0)) s.gearRatios = DEFAULT_DRIVE_SETTINGS.gearRatios;
  return s;
}

export class Drivetrain {
  private gear = 1;
  private rpm = 0;
  private shiftTime = 0;
  private holdTime = 0;
  private downshifting = false;

  reset() {
    this.gear = 1;
    this.rpm = this.shiftTime = this.holdTime = 0;
    this.downshifting = false;
  }
  private engage(gear: number) {
    if (gear === this.gear) return;
    this.downshifting = gear < this.gear;
    this.gear = gear;
    this.shiftTime = 0.20;
    this.holdTime = 0.75;
  }
  shift(direction: -1 | 1, settings: Partial<DriveSettings> = {}) {
    this.engage(clamp(this.gear + direction, 1, effectiveSettings(settings).gearRatios.length));
  }

  step(motion: Motion, dtSeconds: number, options: Partial<DriveSettings> = {}): DriveFrame {
    const s = effectiveSettings(options);
    const dt = clamp(Number.isFinite(dtSeconds) ? dtSeconds : 0, 0, 0.25);
    const shaftRpm = motion.speedMps * 60 * s.finalDrive / (2 * Math.PI * s.wheelRadiusM);
    this.gear = Math.min(this.gear, s.gearRatios.length);
    if (!this.rpm) this.rpm = s.idleRpm;
    this.shiftTime = Math.max(0, this.shiftTime - dt);
    this.holdTime = Math.max(0, this.holdTime - dt);
    if (s.autoShift && this.holdTime === 0) {
      const current = shaftRpm * s.gearRatios[this.gear - 1];
      const upRpm = s.redlineRpm * (s.shiftPoint + 0.17 * clamp(motion.accelerationMps2 / 4, 0, 1));
      if (current > upRpm && this.gear < s.gearRatios.length) {
        this.engage(this.gear + 1);
      } else if (current < 0.32 * s.redlineRpm && this.gear > 1 && shaftRpm * s.gearRatios[this.gear - 2] < upRpm) {
        this.engage(this.gear - 1);
      }
    }
    const shifting = this.shiftTime > 0;
    const coupledRpm = shaftRpm * s.gearRatios[this.gear - 1];
    const target = clamp(coupledRpm, s.idleRpm, s.redlineRpm);
    const match = shifting && this.downshifting && s.revMatch ? 3 : 1;
    const weight = 1 - Math.exp(-dt * 6 * s.rpmResponsiveness * match);
    this.rpm = clamp(this.rpm + (target - this.rpm) * weight, s.idleRpm, s.redlineRpm);
    const cruise = motion.speedMps > 0.4 ? 0.17 + Math.min(motion.speedMps / 200, 0.16) : 0.07;
    const demand = motion.accelerationMps2 >= 0
      ? 0.19 * s.throttleSensitivity * motion.accelerationMps2
      : 0.25 * s.engineBraking * motion.accelerationMps2;
    return { ...motion, gear: this.gear, rpm: this.rpm, load: shifting ? 0 : clamp(cruise + demand, 0, 1),
      overrun: motion.speedMps > 1 && motion.accelerationMps2 * s.engineBraking < -0.35,
      shifting, limiter: coupledRpm >= s.redlineRpm && this.rpm >= 0.985 * s.redlineRpm };
  }
}

/** [seconds since playback start, km/h]. Both traces start/end at rest. */
type SpeedTrace = ReadonlyArray<readonly [number, number]>;
const SCENARIO: SpeedTrace = [[0, 0], [3, 0], [14, 88], [23, 88], [27, 35], [32, 68], [39, 0], [43, 0]];
const REPLAY: SpeedTrace = [[0, 0], [4, 0], [7, 12], [10, 24], [14, 30], [18, 30], [21, 22], [25, 0],
  [29, 0], [33, 18], [38, 48], [41, 54], [46, 54], [49, 45], [55, 15], [58, 0], [62, 0]];

export function sampleTrace(trace: SpeedTrace, elapsed: number): Motion {
  const duration = trace.at(-1)?.[0] ?? 0;
  const time = duration > 0 ? Math.max(0, elapsed) % duration : 0;
  for (let i = 1; i < trace.length; i++) {
    const [end, finalKph] = trace[i];
    if (time >= end) continue;
    const [start, initialKph] = trace[i - 1];
    const accelerationMps2 = (finalKph - initialKph) / (end - start) / 3.6;
    return { speedMps: initialKph / 3.6 + (time - start) * accelerationMps2, accelerationMps2 };
  }
  return { speedMps: 0, accelerationMps2: 0 };
}
export const scriptedMotion = (seconds: number) => sampleTrace(SCENARIO, seconds);
export const replayMotion = (seconds: number) => sampleTrace(REPLAY, seconds);
