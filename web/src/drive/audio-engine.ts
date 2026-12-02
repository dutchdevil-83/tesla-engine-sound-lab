import type { EngineProfile } from './profiles';

export type AudioCommand =
  | { type: 'motion'; rpm: number; load: number; observedAt: number }
  | { type: 'profile'; profile: EngineProfile }
  | { type: 'volume' | 'mute'; value: number | boolean }
  | { type: 'tone'; harmonics: number; turbo: number };

const TAU = Math.PI * 2;
const MAX_GAIN = 0.25;
export const LIVE_SECONDS = 0.25;
const unit = (value: number) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

/** Original mono synthesis. Smoothing, telemetry expiry and fades run on the audio clock. */
export class DriveVoice {
  private phase = 0;
  private whinePhase = 0;
  private whineMix = 0;
  private spool = 0;
  private noiseSeed = 1;
  private previousNoise = 0;
  private filter = 0;
  private targetRpm: number;
  private hz: number;
  private second: number;
  private third: number;
  private cutoff: number;
  private load = 0;
  private gain = 0;
  private volume = 0.2;
  private muted = true;
  private harmonics = 0.5;
  private turbo = 0.5;
  private remainingFrames = 0;
  private readonly glide: number;
  private readonly spoolGlide: number;
  private readonly gainStep: number;

  constructor(private readonly rate: number, private profile: EngineProfile) {
    this.targetRpm = profile.idle_rpm;
    this.hz = profile.idle_rpm * profile.cylinders / 120;
    this.second = profile.harmonic_2;
    this.third = profile.harmonic_3;
    this.cutoff = 1 - Math.exp(-TAU * profile.resonance_hz / rate);
    this.glide = 1 - Math.exp(-1 / (rate * 0.032));
    this.spoolGlide = 1 - Math.exp(-1 / (rate * 0.18));
    this.gainStep = MAX_GAIN / (rate * 0.04);
  }

  command(command: AudioCommand, now: number) {
    switch (command.type) {
      case 'motion': {
        const age = Math.max(0, now - command.observedAt);
        if (!Number.isFinite(age) || command.observedAt > now + 0.1 || age >= LIVE_SECONDS ||
            !Number.isFinite(command.rpm) || !Number.isFinite(command.load)) {
          this.remainingFrames = 0;
          break;
        }
        this.targetRpm = command.rpm;
        this.load = unit(command.load);
        this.remainingFrames = Math.floor((LIVE_SECONDS - age) * this.rate);
        break;
      }
      case 'profile': this.profile = command.profile; break;
      case 'volume': this.volume = unit(Number(command.value)); break;
      case 'mute': this.muted = command.value === true; break;
      case 'tone':
        this.harmonics = unit(command.harmonics);
        this.turbo = unit(command.turbo);
        break;
    }
  }

  render(samples: Float32Array) {
    const p = this.profile;
    const rpm = Math.max(p.idle_rpm - 150, Math.min(p.redline_rpm, this.targetRpm));
    const targetHz = rpm * p.cylinders / 120;
    const targetSecond = p.harmonic_2 * this.harmonics * 2;
    const targetThird = p.harmonic_3 * this.harmonics * 2;
    const targetMix = p.turbo_mix * this.turbo * 2;
    const targetCutoff = 1 - Math.exp(-TAU * p.resonance_hz * (1 + this.load) / this.rate);
    const targetGain = this.muted ? 0 : this.volume * MAX_GAIN * (0.55 + this.load * 0.45);

    for (let i = 0; i < samples.length; i++) {
      const gain = this.remainingFrames > 0 ? targetGain : 0;
      if (this.remainingFrames > 0) this.remainingFrames--;
      this.gain += Math.max(-this.gainStep, Math.min(this.gainStep, gain - this.gain));
      if (this.gain === 0) {
        samples[i] = 0;
        continue;
      }

      this.hz += (targetHz - this.hz) * this.glide;
      this.second += (targetSecond - this.second) * this.glide;
      this.third += (targetThird - this.third) * this.glide;
      this.cutoff += (targetCutoff - this.cutoff) * this.glide;
      this.whineMix += (targetMix - this.whineMix) * this.glide;
      this.spool += (this.load - this.spool) * this.spoolGlide;
      this.phase += this.hz / this.rate;
      this.phase -= Math.floor(this.phase);
      const angle = TAU * this.phase;
      const firing = Math.sin(angle) + this.second * Math.sin(2 * angle) + this.third * Math.sin(3 * angle);
      this.filter += this.cutoff * (firing - this.filter);
      this.whinePhase += (450 + this.hz * 1.6 + this.spool * 340) / this.rate;
      this.whinePhase -= Math.floor(this.whinePhase);
      this.noiseSeed = (Math.imul(this.noiseSeed, 1664525) + 1013904223) >>> 0;
      const noise = this.noiseSeed / 2147483648 - 1;
      const release = Math.max(0, this.spool - this.load) * (noise - this.previousNoise) * 0.5;
      this.previousNoise = noise;
      const turbo = this.whineMix * (Math.sin(TAU * this.whinePhase) * this.spool + release);
      // Fixed mix headroom with a final bounded transfer function.
      samples[i] = this.gain * Math.tanh(0.7 * this.filter + 0.15 * firing + turbo);
    }
  }
}
