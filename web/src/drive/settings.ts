import { profiles } from './profiles';
import { DEFAULT_DRIVE_SETTINGS } from './model';

export const modes = ['GPS Automatic', 'Manual', 'Simulation', 'Replay'] as const;
export type Mode = typeof modes[number];
export const tuning = {
  volume: { label: 'Volume', min: 0, max: 100, step: 1, initial: 20 },
  response: { label: 'RPM response', min: 0.25, max: 2, step: 0.05, initial: 1 },
  sensitivity: { label: 'Throttle sensitivity', min: 0.25, max: 2, step: 0.05, initial: 1 },
  braking: { label: 'Engine braking', min: 0.25, max: 2, step: 0.05, initial: 1 },
  harmonics: { label: 'Harmonic balance', min: 0, max: 1, step: 0.05, initial: 0.5 },
  pops: { label: 'Exhaust pops', min: 0, max: 100, step: 5, initial: 25 },
  turbo: { label: 'Turbo intensity', min: 0, max: 1, step: 0.05, initial: 0.5 },
  idleOffset: { label: 'Idle offset (RPM)', min: -150, max: 300, step: 10, initial: 0 },
  shiftPoint: { label: 'Upshift point (% of redline)', min: 45, max: 82, step: 1, initial: 68 },
  finalDrive: { label: 'Final drive ratio', min: 2, max: 5, step: 0.05, initial: 3.6 },
} as const;
export type Parameter = keyof typeof tuning;
export const parameters = Object.keys(tuning) as Parameter[];
export type Settings = Record<Parameter, number> & { version: 1; mode: Mode; profile: string; ratios: number[] };
export const settingsKey = 'tesl.drive.settings.v1';

export function validRatios(value: unknown): value is number[] {
  return Array.isArray(value) && value.length >= 2 && value.length <= 8 && value.every(
    (v, i) => Number.isFinite(v) && v >= 0.4 && v <= 6 && (i === 0 || v < value[i - 1])
  );
}

export function parseSettings(raw: string | null): Settings {
  let source: Record<string, unknown> = {};
  try {
    const value = JSON.parse(raw ?? 'null');
    if (value?.version === 1) source = value;
  } catch { /* Reset damaged preferences. */ }
  const numbers = {} as Record<Parameter, number>;
  for (const key of parameters) {
    const { min, max, initial } = tuning[key];
    const value = source[key];
    numbers[key] = typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : initial;
  }
  return {
    ...numbers, version: 1, mode: modes.find(m => m === source.mode) ?? modes[0],
    profile: profiles.find(p => p.id === source.profile)?.id ?? 'v8_turbo',
    ratios: validRatios(source.ratios) ? source.ratios : [...DEFAULT_DRIVE_SETTINGS.gearRatios],
  };
}
