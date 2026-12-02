import { describe, expect, it } from 'vitest';
import { DriveVoice } from './audio-engine';
import { getProfile, profiles, PROFILE_VERSION } from './profiles';

const rate = 48000;
function voice(id = 'i5_turbo') {
  const v = new DriveVoice(rate, getProfile(id));
  v.command({ type: 'volume', value: 1 }, 0);
  v.command({ type: 'mute', value: false }, 0);
  return v;
}
function block(v: DriveVoice, frames = 128) {
  const output = new Float32Array(frames);
  v.render(output);
  return output;
}
function drive(v: DriveVoice, rpm: number, load: number) {
  v.command({ type: 'motion', rpm, load, observedAt: 0 }, 0);
}
function maxAbs(values: Float32Array) {
  return values.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);
}

describe('worklet engine', () => {
  it('uses the five shared profile definitions and produces distinct deterministic voices', () => {
    expect(PROFILE_VERSION).toBe(1);
    expect(profiles.map(p => p.id)).toEqual(['i5_turbo', 'inline_six', 'v8_na', 'v8_turbo', 'v12']);
    const sums = profiles.map(p => {
      const first = voice(p.id), second = voice(p.id);
      drive(first, 4000, 0.8); drive(second, 4000, 0.8);
      const samples = block(first, 12000);
      expect(samples).toEqual(block(second, 12000));
      return samples.reduce((sum, s) => sum + Math.abs(s), 0);
    });
    expect(new Set(sums).size).toBe(5);
  });
  it('keeps silence before motion and bounds every sample at extreme volume, RPM and load', () => {
    for (const p of profiles) {
      const v = voice(p.id);
      expect(maxAbs(block(v))).toBe(0);
      v.command({type: 'tone', harmonics: 7, turbo: Infinity}, 0);
      v.command({type: 'volume', value: 100}, 0);
      drive(v, Number.MAX_VALUE, Number.MAX_VALUE);
      const peak = maxAbs(block(v, 12000));
      expect(peak).toBeGreaterThan(0);
      expect(peak).toBeLessThanOrEqual(0.25);
    }
  });
  it('fades on expiry, invalid input, delayed messages and explicit mute; fresh input recovers', () => {
    for (const fault of ['expiry', 'invalid', 'delayed', 'mute']) {
      const v = voice();
      drive(v, 3700, 1);
      expect(maxAbs(block(v, 2400))).toBeGreaterThan(0);
      if (fault === 'invalid') drive(v, NaN, 0.8);
      if (fault === 'delayed') v.command({type: 'motion', rpm: 4000, load: 1, observedAt: 0}, 0.3);
      if (fault === 'mute') v.command({type:'mute', value:true}, 0);
      const faded = block(v, fault === 'expiry' ? 12000 : 2000);
      expect(maxAbs(faded.subarray(-64))).toBe(0);
      v.command({type:'mute', value:false}, 0);
      drive(v, 3100, 0.5);
      expect(maxAbs(block(v))).toBeGreaterThan(0);
    }
  });
  it('preserves phase and interpolates profiles across every switch', () => {
    const v = voice();
    drive(v, 3000, 0.7);
    let previous = block(v, 2200).at(-1)!;
    for (const profile of profiles) {
      v.command({type:'profile', profile},0);
      const next = block(v,128);
      for (const sample of next) {
        expect(Math.abs(sample - previous)).toBeLessThan(0.035);
        previous = sample;
      }
    }
  });
  it('shapes release on a turbo profile, with no turbo contribution for v8_na', () => {
    for (const [id, audible] of [['i5_turbo',true], ['v8_na',false]] as const) {
      const on = voice(id), off = voice(id);
      off.command({type:'tone', harmonics:0.5, turbo:0}, 0);
      for (const v of [on,off]) { drive(v, 3500, 1); block(v,10000); drive(v,3200,0); }
      const a = block(on), b = block(off);
      expect(maxAbs(a.map((s,i)=>s-b[i])) > 0.0001).toBe(audible);
    }
  });
});
