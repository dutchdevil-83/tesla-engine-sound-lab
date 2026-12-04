import type { EngineProfile } from './profiles';

export type AudioCommand =
  | { type: 'motion'; rpm: number; load: number; observedAt: number }
  | { type: 'profile'; profile: EngineProfile }
  | { type: 'volume' | 'mute'; value: number | boolean }
  | { type: 'tone'; harmonics: number; turbo: number }
  | { type: 'pops'; value: number };

const TAU = Math.PI * 2;
const MAX_GAIN = 0.25;
export const LIVE_SECONDS = 0.25;
const unit = (value: number) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

/** Original mono synthesis. Smoothing, telemetry expiry and fades run on the audio clock. */
export class DriveVoice {
  private phase = 0;
  private camPhase = 0;
  private lope = 0;
  private popLevel = 0.25;
  private popEnvelope = 0;
  private popPhase = 0;
  private popEnergy = 0;
  private popPitch = 115;
  private popCountdown = 0;
  private popVoices = 0;
  private liftArmed = false;
  private popCooldown = 0;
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

  private clearOverrun() {
    this.liftArmed = false;
    this.popVoices = 0;
    this.popEnvelope = 0;
  }

  command(command: AudioCommand, now: number) {
    switch (command.type) {
      case 'motion': {
        const age = Math.max(0, now - command.observedAt);
        if (!Number.isFinite(age) || command.observedAt > now + 0.1 || age >= LIVE_SECONDS ||
            !Number.isFinite(command.rpm) || !Number.isFinite(command.load)) {
          this.remainingFrames = 0;
          this.clearOverrun();
          break;
        }
        if (this.remainingFrames === 0) this.clearOverrun();
        this.targetRpm = command.rpm;
        this.load = unit(command.load);
        const aboveIdle = this.targetRpm >= Math.max(1800, this.profile.idle_rpm + 900);
        if (!this.muted && aboveIdle && this.load >= 0.48) this.liftArmed = true;
        if (!aboveIdle) this.clearOverrun();
        if (this.liftArmed && this.load <= 0.17) {
          this.liftArmed = false;
          if (!this.muted && this.popLevel > 0 && this.popCooldown === 0) {
            this.popEnergy = this.popLevel * (this.profile.overrun ?? 0.7);
            this.popPitch = this.profile.exhaust_hz ?? 120;
            this.popCountdown = Math.round(this.rate * 0.007);
            this.popVoices = this.popEnergy > 0.55 ? 3 : this.popEnergy > 0.16 ? 2 : 1;
            this.popCooldown = Math.round(this.rate * 0.36);
          }
        }
        this.remainingFrames = Math.floor((LIVE_SECONDS - age) * this.rate);
        break;
      }
      case 'profile':
        if (command.profile.id !== this.profile.id) this.clearOverrun();
        this.profile = command.profile;
        break;
      case 'volume': this.volume = unit(Number(command.value)); break;
      case 'mute':
        this.muted = command.value === true;
        if (this.muted) this.clearOverrun();
        break;
      case 'pops':
        this.popLevel = unit(command.value);
        if (this.popLevel === 0) this.clearOverrun();
        break;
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
    const targetLope = p.lope ?? 0;
    const decay = Math.exp(-1 / (this.rate * 0.024));
    const targetMix = p.turbo_mix * this.turbo * 2;
    const targetCutoff = 1 - Math.exp(-TAU * p.resonance_hz * (1 + this.load) / this.rate);
    const targetGain = this.muted ? 0 : this.volume * MAX_GAIN * (0.55 + this.load * 0.45);

    for (let i = 0; i < samples.length; i++) {
      const gain = this.remainingFrames > 0 ? targetGain : 0;
      if (this.remainingFrames > 0 && --this.remainingFrames === 0) this.clearOverrun();
      if (this.popCooldown > 0) this.popCooldown--;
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
      this.lope += (targetLope - this.lope) * this.glide;
      this.camPhase = (this.camPhase + this.hz / (p.cylinders * this.rate)) % 1;
      this.phase += this.hz / this.rate;
      this.phase -= Math.floor(this.phase);
      const angle = TAU * this.phase;
      const camAngle = TAU * this.camPhase;
      const lope = this.lope * (1 - 0.55 * this.load);
      const firing = (Math.sin(angle) + this.second * Math.sin(2 * angle) + this.third * Math.sin(3 * angle))
        * (1 + lope * Math.sin(2 * camAngle)) + lope * 0.33 * Math.sin(2 * camAngle);
      this.filter += this.cutoff * (firing - this.filter);
      this.whinePhase += (295 + this.hz * 1.25 + this.spool * 170) / this.rate;
      this.whinePhase -= Math.floor(this.whinePhase);
      this.noiseSeed = (Math.imul(this.noiseSeed, 1664525) + 1013904223) >>> 0;
      const noise = this.noiseSeed / 2147483648 - 1;
      const release = Math.max(0, this.spool - this.load) * (noise - this.previousNoise) * 0.5;
      this.previousNoise = noise;
      // Only a rising boost target produces a whistle; constant load settles to a rumble.
      const boostRise = Math.min(1, Math.max(0, this.load - this.spool) * 2.4);
      const turbo = this.whineMix * (Math.sin(TAU * this.whinePhase) * boostRise + release);
      if (this.popVoices > 0 && --this.popCountdown <= 0) {
        this.popEnvelope = this.popEnergy * (0.78 + 0.16 * noise);
        this.popPhase = 0;
        this.popVoices--;
        this.popCountdown = Math.round(this.rate * (0.052 + 0.013 * noise));
        this.popEnergy *= 0.62;
      }
      let exhaust = 0;
      if (this.popEnvelope > 0.0001) {
        this.popPhase = (this.popPhase + this.popPitch / this.rate) % 1;
        exhaust = this.popEnvelope * (0.52 * noise + 0.62 * Math.sin(TAU * this.popPhase));
        this.popEnvelope *= decay;
      }
      // Fixed mix headroom with a final bounded transfer function.
      samples[i] = this.gain * Math.tanh(0.7 * this.filter + 0.15 * firing + turbo + exhaust);
    }
  }
}
