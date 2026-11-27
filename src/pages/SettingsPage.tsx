import { useEffect, useState } from 'react';
import { logout, useUser } from '../auth';
import { useMapStyle, useSettings } from '../settings';
import { MAP_STYLES } from '../lib/mapStyles';

export function SettingsPage() {
  const user = useUser();
  const { settings, save } = useSettings();
  const mapStyle = useMapStyle();
  const [ftp, setFtp] = useState('');
  const [weight, setWeight] = useState('');
  const [maxHr, setMaxHr] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setFtp(settings.ftp ? String(settings.ftp) : '');
    setWeight(settings.weightKg ? String(settings.weightKg).replace('.', ',') : '');
    setMaxHr(settings.maxHr ? String(settings.maxHr) : '');
  }, [settings]);

  const num = (s: string) => {
    const v = parseFloat(s.replace(',', '.'));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  };

  return (
    <div className="settings-page">
      <h1>Impostazioni</h1>
      <form
        className="card form"
        onSubmit={async (e) => {
          e.preventDefault();
          const s: Record<string, number | null> = {
            ftp: num(ftp) ?? null,
            weightKg: num(weight) ?? null,
            maxHr: num(maxHr) ?? null,
          };
          await save(s as never);
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        }}
      >
        <label>
          FTP (W)
          <input inputMode="numeric" value={ftp} onChange={(e) => setFtp(e.target.value)} placeholder="es. 250" />
        </label>
        <label>
          Peso (kg)
          <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="es. 70,5" />
        </label>
        <label>
          Frequenza cardiaca massima (bpm)
          <input inputMode="numeric" value={maxHr} onChange={(e) => setMaxHr(e.target.value)} placeholder="es. 185" />
        </label>
        <button className="btn primary">{saved ? 'Salvato' : 'Salva'}</button>
      </form>
      <div className="card form">
        <h3>Mappa predefinita</h3>
        <p className="muted">Si usa nella mappa delle uscite e nelle anteprime della home e dei segmenti.</p>
        <div className="map-choice">
          {MAP_STYLES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={'map-option' + (mapStyle === m.id ? ' on' : '')}
              onClick={() => save({ mapStyle: m.id })}
              aria-pressed={mapStyle === m.id}
            >
              <img src={m.tile(12, 2164, 1464)} alt="" loading="lazy" />
              <span>{m.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="card">
        <p>
          Accesso come <b>{user.email}</b>
        </p>
        <button className="btn ghost" onClick={logout}>
          Esci
        </button>
      </div>
    </div>
  );
}
