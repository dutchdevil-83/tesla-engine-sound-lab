import { describe, expect, it } from 'vitest';
import { DEFAULT_DRIVE_SETTINGS, Drivetrain, replayMotion, scriptedMotion, type DriveSettings } from './model';

function run(speed: (t: number) => number, seconds: number, settings: Partial<DriveSettings> = {}) {
  const d = new Drivetrain();
  return Array.from({length:seconds * 20}, (_, i) => {
    const t = i * 0.05, speedMps = speed(t);
    return d.step({speedMps, accelerationMps2:(speedMps-speed(Math.max(0, t-0.05)))/0.05},0.05,settings);
  });
}
describe('virtual drivetrain', () => {
  it('holds a configured idle at rest', () => {
    for (const f of run(() => 0, 2, {idleRpm:650})) expect(f).toMatchObject({rpm:650,gear:1,limiter:false});
  });
  it('upshifts under gradual acceleration and remains stable while cruising', () => {
    const frames = run(t => Math.min(37, t*2), 25);
    expect(Math.max(...frames.map(f=>f.gear))).toBeGreaterThan(2);
    expect(frames.some(f=>f.shifting && f.load===0)).toBe(true);
    for (const [i,f] of frames.entries()) {
      if (i) expect(Math.abs(f.rpm - frames[i-1].rpm)).toBeLessThan(1100);
      expect(f.rpm).toBeLessThanOrEqual(DEFAULT_DRIVE_SETTINGS.redlineRpm);
    }
    expect(frames.at(-1)!.rpm).toBeCloseTo(frames.at(-21)!.rpm, 2);
    expect(frames.at(-1)!.gear).toBe(frames.at(-21)!.gear);
  });
  it('downshifts through braking and returns to idle', () => {
    const frames = run(t => Math.min(t*3, Math.max(0, 40 - Math.max(0,t-16)*4)), 30);
    expect(frames.some(f => f.overrun && f.load===0)).toBe(true);
    expect(frames.some((f,i)=>i>0 && f.gear<frames[i-1].gear && f.shifting)).toBe(true);
    expect(frames.at(-1)!.gear).toBe(1);
    expect(frames.at(-1)!.rpm).toBeCloseTo(DEFAULT_DRIVE_SETTINGS.idleRpm);
  });
  it('caps RPM in a locked gear and supports tunable ratio and shift point', () => {
    const locked = run(()=>65,5,{autoShift:false,redlineRpm:6800});
    expect(locked.at(-1)).toMatchObject({gear:1,limiter:true});
    const low = run(t=>t*2,12,{shiftPoint:0.45});
    const high = run(t=>t*2,12,{shiftPoint:0.82});
    expect(low.findIndex(f=>f.gear>1)).toBeLessThan(high.findIndex(f=>f.gear>1));
    expect(run(()=>8,3,{autoShift:false,finalDrive:4.7}).at(-1)!.rpm)
      .toBeGreaterThan(run(()=>8,3,{autoShift:false,finalDrive:3}).at(-1)!.rpm);
  });
  it('bounds manually selected gears', () => {
    const d = new Drivetrain();
    const settings = {gearRatios:[2,1],autoShift:false};
    for (let i=0;i<4;i++) d.shift(1,settings);
    expect(d.step({speedMps:3,accelerationMps2:0},0.1,settings).gear).toBe(2);
    d.reset();
    expect(d.step({speedMps:3,accelerationMps2:0},0.1,settings).gear).toBe(1);
  });
  it('replays coordinate-free speed traces reproducibly, including idle, cruise and braking', () => {
    expect(replayMotion(5)).toEqual(replayMotion(67));
    expect(scriptedMotion(10)).toEqual(scriptedMotion(53));
    for (const f of [scriptedMotion,replayMotion]) {
      const points = Array.from({length:60},(_,s)=>f(s));
      expect(points.some(p=>p.speedMps===0)).toBe(true);
      expect(points.some(p=>p.accelerationMps2<0)).toBe(true);
      expect(points.some(p=>p.accelerationMps2>0)).toBe(true);
      expect(points.some(p=>p.speedMps>0 && p.accelerationMps2===0)).toBe(true);
      expect(Object.keys(f(0)).sort()).toEqual(['accelerationMps2','speedMps']);
    }
  });
});
