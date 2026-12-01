import type { Motion } from './model';

const MAX_AGE_MS = 4500;
const MAX_ACCURACY_M = 35;
const MAX_SPEED_MPS = 83.4;
const MAX_ACCEL_MPS2 = 13;
const MAX_BRAKING_MPS2 = 18;

export interface GpsUpdate {
  status: 'waiting' | 'live' | 'stale' | 'invalid' | 'denied' | 'unavailable';
  message: string;
  motion: Motion | null;
  accuracyM: number | null;
  speedSource: 'browser' | 'derived' | null;
}

type PositionInput = Pick<GeolocationPosition, 'timestamp'> & {
  coords: Pick<GeolocationCoordinates, 'latitude' | 'longitude' | 'speed' | 'accuracy'>;
};
type Watcher = Pick<Geolocation, 'watchPosition' | 'clearWatch'>;
interface Fix {
  lat: number;
  lon: number;
  time: number;
  accuracy: number;
  rawSpeed: number | null;
  motion: Motion | null;
}

function silent(status: GpsUpdate['status'], message: string, accuracyM: number | null = null): GpsUpdate {
  return { status, message, accuracyM, speedSource: null, motion: null };
}

function distanceM(prior: Fix, latitude: number, longitude: number) {
  const rad = Math.PI / 180;
  const h = Math.sin((latitude - prior.lat) * rad / 2) ** 2 +
    Math.cos(latitude * rad) * Math.cos(prior.lat * rad) * Math.sin((longitude - prior.lon) * rad / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** Only the last accepted fix lives in memory; no coordinates cross this boundary. */
export class GpsFilter {
  private last: Fix | null = null;

  reset() { this.last = null; }

  read({ coords, timestamp }: PositionInput, now: number): GpsUpdate {
    const { latitude, longitude, speed, accuracy } = coords;
    const age = now - timestamp;
    if (!Number.isFinite(age) || age < 0 || age >= MAX_AGE_MS) {
      return silent('stale', 'GPS fix is outside the freshness window.');
    }
    if (![latitude, longitude, accuracy].every(Number.isFinite) || Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180 || accuracy < 0 || accuracy > MAX_ACCURACY_M) {
      return silent('invalid', 'Waiting for an accurate GPS position.');
    }
    if (speed != null && (!Number.isFinite(speed) || speed < 0 || speed > MAX_SPEED_MPS)) {
      return silent('invalid', 'The GPS speed is invalid.', accuracy);
    }
    const last = this.last;
    if (last && timestamp <= last.time) return silent('invalid', 'GPS fixes arrived out of order.', accuracy);
    const dt = last ? (timestamp - last.time) / 1000 : 0;
    const prior = dt * 1000 < MAX_AGE_MS ? last : null;
    let rawSpeed = speed, acceleration = 0;
    if (prior) {
      const distance = distanceM(prior, latitude, longitude);
      const uncertainty = prior.accuracy + accuracy;
      if (distance > MAX_SPEED_MPS * dt + uncertainty ||
          (speed != null && prior.rawSpeed != null && distance > Math.max(speed, prior.rawSpeed) * dt + uncertainty + 2)) {
        return silent('invalid', 'An implausible GPS position jump interrupted tracking.', accuracy);
      }
      if (rawSpeed == null) {
        if (dt < 0.25) return silent('waiting', 'Waiting for a longer interval to estimate speed.', accuracy);
        rawSpeed = distance <= Math.max(prior.accuracy, accuracy) ? 0 : distance / dt;
      }
      if (rawSpeed > MAX_SPEED_MPS) return silent('invalid', 'The derived GPS speed is implausible.', accuracy);
      if (prior.rawSpeed !== null) {
        const change = rawSpeed - prior.rawSpeed;
        if (change > dt * MAX_ACCEL_MPS2 + 1 || -change > dt * MAX_BRAKING_MPS2 + 1) {
          return silent('invalid', 'An implausible GPS speed change interrupted tracking.', accuracy);
        }
        acceleration = Math.max(-MAX_BRAKING_MPS2, Math.min(MAX_ACCEL_MPS2, change / dt));
      }
    }
    let motion: Motion | null = null;
    if (rawSpeed != null) {
      const previous = prior?.motion;
      const weight = 1 - Math.exp(-dt / 0.7);
      motion = {
        speedMps: previous && rawSpeed > 0 ? previous.speedMps + weight * (rawSpeed - previous.speedMps) : rawSpeed,
        accelerationMps2: previous ? previous.accelerationMps2 + weight * (acceleration - previous.accelerationMps2) : acceleration,
      };
    }
    this.last = { lat: latitude, lon: longitude, accuracy, time: timestamp, rawSpeed: rawSpeed ?? null, motion };
    if (!motion) return silent('waiting', 'Waiting for a second fix to estimate speed.', accuracy);
    return { status: 'live', message: speed == null ? 'Speed estimated from consecutive fixes.' : 'Using phone-reported GPS speed.',
      motion, accuracyM: accuracy, speedSource: speed == null ? 'derived' : 'browser' };
  }
}

/** Invoke on explicit session start; the returned cleanup disables queued callbacks as well. */
export function startGps(onUpdate: (update: GpsUpdate) => void, source?: Watcher | null): () => void {
  let active = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watcher: Watcher | null | undefined;
  let id: number | undefined;
  const filter = new GpsFilter();
  const stop = () => {
    if (!active) return;
    active = false;
    clearTimeout(timer);
    filter.reset();
    if (id !== undefined) watcher?.clearWatch(id);
  };
  onUpdate(silent('waiting', 'Waiting for location permission and a GPS fix.'));
  try {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      onUpdate(silent('unavailable', 'Location requires HTTPS or localhost.'));
      return stop;
    }
    watcher = source === undefined ? globalThis.navigator?.geolocation : source;
    if (!watcher) {
      onUpdate(silent('unavailable', 'This browser has no location provider.'));
      return stop;
    }
    id = watcher.watchPosition(position => {
      if (!active) return;
      clearTimeout(timer);
      const now = Date.now();
      const update = filter.read(position, now);
      onUpdate(update);
      if (active && (update.status === 'live' || update.status === 'waiting')) {
        timer = setTimeout(() => {
          if (!active) return;
          filter.reset();
          onUpdate(silent('stale', 'GPS fixes stopped. Waiting for a fresh fix.'));
        }, Math.max(0, MAX_AGE_MS - (now - position.timestamp)));
      }
    }, error => {
      if (!active) return;
      clearTimeout(timer);
      filter.reset();
      if (error.code === 1) onUpdate(silent('denied', 'Location permission was denied. Allow location in browser settings or use Simulation.'));
      else if (error.code === 3) onUpdate(silent('stale', 'Location timed out. Waiting for a fresh fix.'));
      else onUpdate(silent('unavailable', 'The phone could not determine its location.'));
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: MAX_AGE_MS });
  } catch {
    onUpdate(silent('unavailable', 'The browser could not start location tracking.'));
  }
  return stop;
}
