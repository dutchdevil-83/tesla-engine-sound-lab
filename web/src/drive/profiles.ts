import spec from '../../../software/engine_sound_lab/profiles.v1.json';

export type EngineProfile = Readonly<typeof spec.profiles[number]>;
export const profiles: readonly EngineProfile[] = spec.profiles;
export const PROFILE_VERSION = spec.version;

export function getProfile(id: string): EngineProfile {
  const found = profiles.find(p => p.id === id);
  if (!found) throw new Error('Unknown engine profile.');
  return found;
}
