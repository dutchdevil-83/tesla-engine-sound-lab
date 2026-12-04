import { afterEach, describe, expect, it, vi } from 'vitest';
import { GpsFilter, startGps, type GpsUpdate } from './gps';

const epoch = 5_000_000;
function position(seconds: number, speed: number | null, longitude = 0, accuracy = 2) {
  return { timestamp: epoch + seconds * 1000, coords: {latitude: 0, longitude, accuracy, speed} };
}
describe('phone location filter', () => {
  it('distinguishes native stationary speed, absent motion and bad values', () => {
    const filter = new GpsFilter();
    expect(filter.read(position(0, null), epoch).motion).toBeNull();
    expect(filter.read(position(1, 0), epoch + 1000)).toMatchObject({status:'live', speedSource:'browser', motion:{speedMps:0}});
    for (const speed of [NaN, Infinity, -1, 100]) {
      expect(filter.read(position(2, speed), epoch + 2000)).toMatchObject({status:'invalid', motion:null});
    }
  });
  it('converts speed to km/h and estimates acceleration using the actual sample interval', () => {
    const filter = new GpsFilter();
    expect(filter.read(position(0, 10), epoch).motion!.speedMps * 3.6).toBe(36);
    const {motion} = filter.read(position(1, 13, 0.0001), epoch + 1000);
    expect(motion!.speedMps).toBeGreaterThan(12);
    expect(motion!.speedMps).toBeLessThan(13);
    expect(motion!.accelerationMps2).toBeCloseTo(3 * (1 - Math.exp(-1/0.7)));
  });
  it('uses displacement when native speed is missing and suppresses coordinate jitter', () => {
    const filter = new GpsFilter();
    filter.read(position(0, null), epoch);
    const actual = filter.read(position(1, null, 0.0001), epoch + 1000);
    expect(actual.speedSource).toBe('derived');
    expect(actual.motion!.speedMps).toBeCloseTo(11.12, 1);
    expect(filter.read(position(2, null, 0.00011), epoch + 2000).motion?.speedMps).toBe(0);
    expect(JSON.stringify(actual)).not.toMatch(/latitude|longitude|timestamp|coords/);
  });
  it('requires sufficient interval for displacement and refuses a stale displacement baseline', () => {
    const filter = new GpsFilter();
    filter.read(position(0, null), epoch);
    expect(filter.read(position(0.1, null), epoch + 100).status).toBe('waiting');
    expect(filter.read(position(0.5, null, 0.00005), epoch + 500).motion?.speedMps).toBeCloseTo(11.12, 1);
    expect(filter.read(position(5, null, 0.5), epoch+5000).status).toBe('waiting');
  });
  it('rejects invalid coordinates, inaccurate, old, reversed and future fixes', () => {
    const filter = new GpsFilter();
    filter.read(position(1, 5), epoch + 1000);
    for (const p of [position(2, 5, NaN), position(2, 5, 200), position(2, 5, 0, -1), position(2, 5, 0, 60), position(0, 5)]) {
      expect(filter.read(p, epoch + 2000).status).toBe('invalid');
    }
    for (const time of [epoch, epoch + 5500, Infinity]) expect(filter.read(position(1, 5), time).status).toBe('stale');
  });
  it('rejects speed and position spikes without poisoning the next good fix', () => {
    const filter = new GpsFilter();
    filter.read(position(0, 5), epoch);
    expect(filter.read(position(1, 50), epoch + 1000).motion).toBeNull();
    expect(filter.read(position(1, 6, 8), epoch + 1000).motion).toBeNull();
    expect(filter.read(position(1, 6, 0.00005), epoch + 1000).status).toBe('live');
  });
});

describe('watch lifecycle', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  it('expires based on fix time and clears last location and queued callbacks on stop', () => {
    vi.useFakeTimers();
    vi.setSystemTime(epoch + 1000);
    const watchPosition = vi.fn<Geolocation['watchPosition']>().mockReturnValue(7);
    const clearWatch = vi.fn();
    const updates: GpsUpdate[] = [];
    const stop = startGps(u => updates.push(u), {watchPosition, clearWatch});
    const [success, fail, options] = watchPosition.mock.calls[0];
    expect(options).toMatchObject({enableHighAccuracy:true,maximumAge:0});
    success(position(0, 5) as GeolocationPosition);
    vi.advanceTimersByTime(3499);
    expect(updates.at(-1)?.status).toBe('live');
    vi.advanceTimersByTime(1);
    expect(updates.at(-1)).toMatchObject({status:'stale',motion:null});
    fail?.({code:1} as GeolocationPositionError);
    expect(updates.at(-1)?.status).toBe('denied');
    success(position(4.5, 0) as GeolocationPosition);
    expect(updates.at(-1)?.motion?.speedMps).toBe(0);
    const count = updates.length;
    stop(); stop();
    expect(clearWatch.mock.calls).toEqual([[7]]);
    success(position(6, 3) as GeolocationPosition);
    vi.advanceTimersByTime(60_000);
    expect(updates).toHaveLength(count);
  });
  it('reports unsupported or insecure devices without opening a watch', () => {
    const onUpdate = vi.fn();
    startGps(onUpdate, null)();
    expect(onUpdate.mock.lastCall?.[0].status).toBe('unavailable');
    const watchPosition = vi.fn();
    vi.stubGlobal('window', {isSecureContext:false});
    startGps(onUpdate, {watchPosition, clearWatch:vi.fn()})();
    expect(watchPosition).not.toHaveBeenCalled();
    expect(onUpdate.mock.lastCall?.[0].message).toContain('HTTPS');
  });
});
