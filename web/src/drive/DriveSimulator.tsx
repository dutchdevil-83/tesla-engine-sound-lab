import { useEffect, useState } from 'react';
import { Activity, ArrowLeft, ChevronDown, Power, SlidersHorizontal } from 'lucide-react';
import { getProfile, profiles } from './profiles';
import { modes, parameters, parseSettings, settingsKey, tuning, validRatios, type Parameter, type Settings } from './settings';
import { useDriveSession } from './useDriveSession';
import './drive.css';

function Range({ label, value, min, max, step, unit = '', onChange }: {
  label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (value: number) => void
}) {
  return <label className="drive-slider"><span>{label}</span><output>{value}{unit}</output>
    <input aria-label={label} type="range" min={min} max={max} step={step} value={value}
      onChange={event => onChange(Number(event.target.value))}/></label>;
}

export function DriveSimulator() {
  const [settings, setSettings] = useState(() => {
    try { return parseSettings(localStorage.getItem(settingsKey)) } catch { return parseSettings(null) }
  });
  const [manual, setManual] = useState({ rpm: 1500, gear: 1, throttle: 0.25 });
  const [ratioText, setRatioText] = useState(settings.ratios.join(', '));
  const [ratioError, setRatioError] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const [storageFailed, setStorageFailed] = useState(false);
  const { phase, notice, gps, frame, start, stop } = useDriveSession(settings, manual);
  const profile = getProfile(settings.profile);
  const isGps = settings.mode === 'GPS Automatic';
  const active = phase !== 'Stopped';

  useEffect(() => {
    const network = () => setOnline(navigator.onLine);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    return () => {
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
    };
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(settingsKey, JSON.stringify(settings));
      setStorageFailed(false);
    } catch { setStorageFailed(true) }
  }, [settings]);

  function change<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings(previous => ({ ...previous, [key]: value }));
  }
  function parameter(key: Parameter) {
    return <Range key={key} {...tuning[key]} value={settings[key]} unit={key === 'volume' || key === 'pops' ? '%' : ''}
      onChange={value => change(key, value)}/>;
  }
  function applyRatios() {
    const ratios = ratioText.split(',').map(Number);
    if (validRatios(ratios)) {
      change('ratios', ratios);
      setRatioError('');
    } else {
      setRatioError('Enter 2–8 decreasing ratios between 0.4 and 6. Previous ratios are active.');
    }
  }

  return <main className="drive" lang="en"><div className="drive-wrap">
    <header className="drive-header"><a href="#/dashboard"><ArrowLeft size={16}/> Portal</a>
      <span><Activity size={18}/> TESLA ENGINE SOUND LAB</span></header>
    <div className="drive-heading"><h1>Drive simulator</h1><span>{online ? 'Online' : 'Offline'}</span></div>

    <section className="instrument" aria-label="Drive instruments">
      <div className="drive-source"><i className={phase === 'Running' && (!isGps || gps?.motion) ? 'lit' : ''}/>
        {settings.mode}<span>{isGps ? gps?.status ?? 'Inactive' : 'Synthetic input'}</span></div>
      <div className="drive-readings">
        <div><small>{isGps ? 'GPS SPEED' : 'VIRTUAL SPEED'}</small>
          <strong>{frame.speed === null ? '—' : Math.round(frame.speed)}</strong><b>km/h</b></div>
        <div className="drive-gear"><small>VIRTUAL GEAR</small><strong>{frame.rpm ? frame.gear : '—'}</strong></div>
      </div>
      <div className="tach-label"><span>VIRTUAL RPM</span><b>{Math.round(frame.rpm).toLocaleString('en-US')}</b></div>
      <meter aria-label="Virtual RPM" min="0" max={profile.redline_rpm} value={frame.rpm}/>
      <div className="tach-scale"><span>0</span><span>{profile.redline_rpm.toLocaleString('en-US')} RPM</span></div>
    </section>

    <div className="drive-grid"><section className="drive-panel">
      <h2>Engine controls</h2>
      <button className={'ignition ' + (active ? 'running' : '')} disabled={phase === 'Stopping'}
        onClick={active ? () => stop() : () => void start()}>
        <Power size={20}/>{active ? 'Stop engine' : 'Start engine'}</button>
      <p className="drive-note">Configure while parked or as a passenger. Start with phone audio.</p>
      <label>Telemetry source<select value={settings.mode} onChange={event => {
        stop();
        change('mode', modes.find(m => m === event.target.value)!);
      }}>{modes.map(m => <option key={m}>{m}</option>)}</select></label>
      <label>Engine profile<select value={settings.profile} onChange={event => change('profile', event.target.value)}>
        {(['American muscle', 'Custom builds', 'Original profiles'] as const).map(group => <optgroup key={group} label={group}>
          {profiles.filter(p => (p.group ?? 'Original profiles') === group).map(p =>
            <option key={p.id} value={p.id}>{p.label}</option>)}
        </optgroup>)}</select></label>
      {parameter('volume')}
      {parameter('pops')}
      <p className="drive-note">Pops on throttle lift above idle. Set to 0% to turn them off.</p>

    </section><section className="drive-panel">
      <h2>Session diagnostics</h2>
      <dl>{Object.entries({
        'Audio context': phase, 'Output': 'Device default', 'GPS signal': isGps ? gps?.status ?? 'Inactive' : 'Unused',
        'Position accuracy': gps?.accuracyM != null ? '±' + Math.round(gps.accuracyM) + ' m' : '—',
        'Virtual throttle': frame.rpm ? Math.round(frame.load * 100) + '%' : '—',
      }).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
      <p role="status" className="drive-note">{notice || (isGps && gps ? gps.message : '')}</p>
      {isGps && gps && !gps.motion && <button className="drive-alt" onClick={() => {
        stop();
        change('mode', 'Simulation');
      }}>Use simulation</button>}
    </section></div>

    {settings.mode === 'Manual' && <section className="drive-panel">
      <h2>Manual input</h2>
      <Range label="Manual RPM" value={Math.min(profile.redline_rpm, Math.max(profile.idle_rpm + settings.idleOffset, manual.rpm))}
        min={profile.idle_rpm + settings.idleOffset} max={profile.redline_rpm} step={1}
        onChange={rpm => setManual(previous => ({ ...previous, rpm }))}/>
      <Range label="Manual gear" value={Math.min(settings.ratios.length, manual.gear)} min={1} max={settings.ratios.length} step={1}
        onChange={gear => setManual(previous => ({ ...previous, gear }))}/>
      <Range label="Manual throttle" value={Math.round(100 * manual.throttle)} min={0} max={100} step={1} unit="%"
        onChange={percent => setManual(previous => ({ ...previous, throttle: percent / 100 }))}/>
    </section>}
    <details className="drive-panel drive-settings">
      <summary><SlidersHorizontal size={18}/> Drivetrain &amp; sound settings <ChevronDown size={16}/></summary>
      {parameters.filter(key => key !== 'volume' && key !== 'pops').map(parameter)}
      <label>Gear ratios, first to last<input type="text" value={ratioText} aria-invalid={Boolean(ratioError)}
        aria-describedby={ratioError ? 'ratio-error' : undefined} onChange={e => setRatioText(e.target.value)}
        onBlur={applyRatios} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}/></label>
      {ratioError && <p id="ratio-error" role="alert">{ratioError}</p>}
    </details>
    {storageFailed && <p className="drive-note" role="status">Browser storage is unavailable. Settings apply to this session.</p>}
  </div></main>;
}
