import { expect, it } from 'vitest';
import { parseSettings, validRatios } from './settings';

it('recovers missing, broken and future settings safely', () => {
  const defaults = parseSettings(null);
  for (const raw of ['{', 'null', '42', '{"version":2,"volume":99}']) {
    expect(parseSettings(raw)).toEqual(defaults);
  }
});
it('persists only allowlisted preferences and valid ratios', () => {
  const settings = parseSettings(JSON.stringify({version:1, longitude:5, speed:100, mode:'Replay',
    volume:101, ratios:[3.5, 1.6, 1], idleOffset:70}));
  expect(settings).toEqual({...parseSettings(null), mode:'Replay', ratios:[3.5,1.6,1], idleOffset:70});
  expect(parseSettings(JSON.stringify(settings))).toEqual(settings);
  for(const ratios of [[], [1], [1,2], [3,3], [Infinity,1], [3,0.1]]) expect(validRatios(ratios)).toBe(false);
});

it('keeps legacy settings and round-trips new presets and pop levels', () => {
  expect(parseSettings('{"version":1,"profile":"v8_na"}')).toMatchObject({profile:'v8_na', pops:25});
  expect(parseSettings('{"version":1,"profile":"custom_mustang_v12","pops":0}'))
    .toMatchObject({profile:'custom_mustang_v12', pops:0});
  expect(parseSettings('{"version":1,"pops":101}').pops).toBe(25);
});
