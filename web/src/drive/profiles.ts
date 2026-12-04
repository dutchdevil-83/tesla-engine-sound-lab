import spec from '../../../software/engine_sound_lab/profiles.v1.json';

export type EngineProfile = Readonly<typeof spec.profiles[number] & {
  group?: 'American muscle' | 'Custom builds';
  lope?: number;
  overrun?: number;
  exhaust_hz?: number;
}>;

// Browser-only, original synthesized interpretations. Bench profile IDs and settings stay compatible.
export const profiles: readonly EngineProfile[] = [
  ...spec.profiles,
  { id: 'mustang_gt_v8', label: 'Mustang GT-style V8 (cross-plane)', group: 'American muscle',
    cylinders: 8, idle_rpm: 700, redline_rpm: 7400, harmonic_2: 0.56, harmonic_3: 0.25,
    resonance_hz: 205, turbo_mix: 0, lope: 0.20, overrun: 1.08, exhaust_hz: 117 },
  { id: 'mustang_gt350_v8', label: 'Mustang GT350-style V8 (flat-plane)', group: 'American muscle',
    cylinders: 8, idle_rpm: 830, redline_rpm: 8250, harmonic_2: 0.38, harmonic_3: 0.42,
    resonance_hz: 310, turbo_mix: 0, lope: 0.04, overrun: 0.82, exhaust_hz: 195 },
  { id: 'hotrod_big_block', label: 'Classic big-block V8 hot rod', group: 'American muscle',
    cylinders: 8, idle_rpm: 630, redline_rpm: 5700, harmonic_2: 0.72, harmonic_3: 0.14,
    resonance_hz: 135, turbo_mix: 0, lope: 0.44, overrun: 1.35, exhaust_hz: 87 },
  { id: 'hotrod_blown_v8', label: 'Blown V8 drag hot rod', group: 'American muscle',
    cylinders: 8, idle_rpm: 880, redline_rpm: 6800, harmonic_2: 0.58, harmonic_3: 0.35,
    resonance_hz: 175, turbo_mix: 0.09, lope: 0.30, overrun: 1.15, exhaust_hz: 104 },
  { id: 'custom_mustang_v12', label: 'Mustang-style V12 swap (fictional)', group: 'Custom builds',
    cylinders: 12, idle_rpm: 780, redline_rpm: 7900, harmonic_2: 0.35, harmonic_3: 0.15,
    resonance_hz: 215, turbo_mix: 0, lope: 0.12, overrun: 1.0, exhaust_hz: 151 },
];
export const PROFILE_VERSION = spec.version;

export function getProfile(id: string): EngineProfile {
  const found = profiles.find(p => p.id === id);
  if (!found) throw new Error('Unknown engine profile.');
  return found;
}
