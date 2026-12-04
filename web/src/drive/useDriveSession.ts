import { useEffect, useRef, useState } from 'react';
import { DriveAudio } from './audio';
import { getProfile } from './profiles';
import { startGps, type GpsUpdate } from './gps';
import { DEFAULT_DRIVE_SETTINGS, Drivetrain, scriptedMotion, replayMotion } from './model';
import type { Settings } from './settings';

export type ManualControls = { rpm: number; gear: number; throttle: number };
const emptyFrame = { speed: null as number | null, rpm: 0, gear: 1, load: 0 };
type Phase = 'Stopped' | 'Starting' | 'Running' | 'Stopping';

export function useDriveSession(settings: Settings, manual: ManualControls) {
  const [phase, setPhase] = useState<Phase>('Stopped');
  const [notice, setNotice] = useState('');
  const [gps, setGps] = useState<GpsUpdate | null>(null);
  const [frame, setFrame] = useState(emptyFrame);
  const latest = useRef({ settings, manual });
  latest.current = { settings, manual };
  const dispose = useRef<(() => Promise<void>) | null>(null);
  const closing = useRef(false);
  const mounted = useRef(true);
  const audioRef = useRef<DriveAudio | null>(null);

  function stop(message = '') {
    setNotice(message);
    setFrame(emptyFrame);
    setGps(null);
    const release = dispose.current;
    if (!release) return;
    setPhase('Stopping');
    closing.current = true;
    void release().finally(() => {
      closing.current = false;
      if (mounted.current) setPhase('Stopped');
    });
  }

  useEffect(() => {
    mounted.current = true;
    function hide() {
      if (dispose.current && document.hidden) stop('Session ended while the app was hidden. Tap Start engine to resume.');
    }
    const leave = () => stop('Session ended.');
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', leave);
    return () => {
      mounted.current = false;
      void dispose.current?.();
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', leave);
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setProfile(settings.profile);
    audioRef.current?.setVolume(settings.volume / 100);
    audioRef.current?.setTone(settings.harmonics, settings.turbo);
    audioRef.current?.setPops(settings.pops / 100);
  }, [settings.profile, settings.volume, settings.harmonics, settings.turbo, settings.pops]);

  async function start() {
    if (dispose.current || closing.current) return;
    const mode = settings.mode;
    let live = true;
    let timer = 0;
    let releaseGps: (() => void) | undefined;
    let fix: GpsUpdate | null = null;
    const audio = new DriveAudio(() => {
      if (live) stop('Audio interrupted. Tap Start engine to resume.');
    });
    audioRef.current = audio;
    dispose.current = async () => {
      live = false;
      dispose.current = null;
      audioRef.current = null;
      window.clearInterval(timer);
      releaseGps?.();
      try { await audio.stop() } catch { /* The browser may already have closed the device. */ }
    };
    setPhase('Starting');
    setNotice('');
    try {
      audio.setMuted(true);
      audio.setVolume(settings.volume / 100);
      audio.setTone(settings.harmonics, settings.turbo);
      audio.setPops(settings.pops / 100);
      await audio.start(settings.profile);
      if (!live) return;
      audio.setProfile(latest.current.settings.profile);
      const drivetrain = new Drivetrain();
      if (mode === 'GPS Automatic') {
        releaseGps = startGps(update => {
          if (!live) return;
          fix = update;
          setGps(update);
          if (!update.motion) {
            audio.setMuted(true);
            setFrame(emptyFrame);
          }
        });
      }
      const started = performance.now();
      let previous = started;
      let traceTick = 0;
      function tick() {
        if (!live) return;
        const now = performance.now();
        const dt = Math.min(0.15, (now - previous) / 1000);
        previous = now;
        const { settings: s, manual: m } = latest.current;
        const profile = getProfile(s.profile);
        const idleRpm = profile.idle_rpm + s.idleOffset;
        let value: typeof emptyFrame;
        if (mode === 'Manual') {
          const rpm = Math.min(profile.redline_rpm, Math.max(idleRpm, m.rpm));
          const gear = Math.min(m.gear, s.ratios.length);
          const wheelRpm = rpm / (s.ratios[gear - 1] * s.finalDrive);
          value = { rpm, gear, load: m.throttle, speed: wheelRpm * 2 * Math.PI * DEFAULT_DRIVE_SETTINGS.wheelRadiusM * 0.06 };
        } else {
          // Advance generated scenarios on fixed model steps so repeated traces yield the same frames.
          const traceTime = traceTick * 0.05;
          const motion = mode === 'GPS Automatic' ? fix?.motion :
            mode === 'Replay' ? replayMotion(traceTime) : scriptedMotion(traceTime);
          if (!motion) return;
          traceTick++;
          const f = drivetrain.step(motion, mode === 'GPS Automatic' ? dt : 0.05, {
            idleRpm, redlineRpm: profile.redline_rpm, gearRatios: s.ratios, finalDrive: s.finalDrive,
            shiftPoint: s.shiftPoint / 100, rpmResponsiveness: s.response,
            throttleSensitivity: s.sensitivity, engineBraking: s.braking,
          });
          value = { speed: motion.speedMps * 3.6, rpm: f.rpm, gear: f.gear, load: f.load };
        }
        audio.update(value.rpm, value.load);
        audio.setMuted(false);
        setFrame(value);
      }
      tick();
      timer = window.setInterval(tick, 50);
      setPhase('Running');
    } catch (error) {
      if (live) stop(error instanceof Error ? error.message : 'Audio could not start on this device.');
    }
  }
  return { phase, notice, gps, frame, start, stop };
}
